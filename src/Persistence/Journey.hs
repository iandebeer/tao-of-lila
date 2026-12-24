{-# LANGUAGE OverloadedStrings #-}
module Persistence.Journey (getJourney, commandJourney) where

import Control.Exception (throwIO)
import Data.Aeson (Result (..), fromJSON, toJSON, object, (.=), (.:), withObject)
import Data.Aeson.Types (parseMaybe)
import qualified Data.Aeson.KeyMap as KM
import Data.Aeson (Value (..))
import Data.Maybe (fromMaybe)
import qualified Data.Text as T
import Database.PostgreSQL.Simple
import qualified Database.PostgreSQL.Simple.Newtypes as PG
import Domain.Contemplation (ContemplationResponse (..))
import Domain.Game
import Domain.Journey
import Domain.Types (DomainData, LeelaState (stateId))
import Runtime.Casting (freshCastingState)
import qualified Engine.Casting as Casting
import Engine.Game (applyCastingMovement, movementAmount, castingLanding, castingTransition, transitionAt, BoardTransition (..))
import qualified Persistence.Analytics as Analytics
import Persistence.Postgres (Store, readingAIAllowed, guardPersona, selectedPersonaId, StoreError (..), withStore, loadGameView, resolveState)

getJourney :: Store -> DomainData -> User -> IO Value
getJourney store domain user = withStore store $ \connection -> withTransaction connection $ do
  workflow <- loadLocked connection domain user
  projection connection domain user workflow

commandJourney :: Store -> DomainData -> User -> JourneyCommand -> IO Value
commandJourney store domain user command = withStore store $ \connection -> withTransaction connection $ do
  if commandPersonaId command /= Nothing && commandPersonaId command /= selectedPersonaId user then throwIO (Conflict "Selected Persona changed. Reload before continuing.") else pure ()
  current <- loadLocked connection domain user
  if expectedRevision command /= workflowRevision current then throwIO (Conflict "Journey changed. Reload the saved encounter before continuing.") else pure ()
  if allowedStage (commandAction command) (workflowStage current) then pure () else throwIO (Conflict "This action is not available at the current journey stage")
  next <- transition connection domain user current command
  if commandAction command == "begin" then do
    _ <- execute connection "UPDATE journey_workflows SET cast_note_snapshot=tile_note WHERE persona_id=?" (Only (selectedPersonaId user))
    pure ()
  else pure ()
  if commandAction command == "acknowledge" then do
    _ <- execute connection "UPDATE journey_workflows SET tile_note='',cast_note_snapshot='' WHERE persona_id=?" (Only (selectedPersonaId user))
    pure ()
  else pure ()
  if commandAction command == "visual" then pure () else Analytics.recordActivity connection (userId user)
  let saved = next {workflowRevision = workflowRevision current + 1}
  _ <- execute connection "UPDATE journey_workflows SET document = ?, updated_at = now() WHERE persona_id = ?" (PG.Aeson saved, selectedPersonaId user)
  projection connection domain user saved

loadLocked :: Connection -> DomainData -> User -> IO Workflow
loadLocked connection domain user = do
  guardPersona connection user
  -- A missing or incompatible board is recoverable; it is not an auth failure.
  _ <- execute connection "INSERT INTO game_sessions(user_id,persona_id) VALUES (?,?) ON CONFLICT(persona_id) DO NOTHING" (userId user,selectedPersonaId user)
  positions <- query connection "SELECT current_state_id,previous_state_id,casting FROM game_sessions WHERE persona_id = ? FOR UPDATE" (Only (selectedPersonaId user)) :: IO [(Int,Maybe Int,Maybe (PG.Aeson Value))]
  (current,previous,rawCasting) <- case positions of
    [position] -> pure position
    _ -> throwIO (CorruptData "Could not restore journey position")
  rows <- query connection "SELECT document FROM journey_workflows WHERE persona_id = ? FOR UPDATE" (Only (selectedPersonaId user)) :: IO [Only (PG.Aeson Value)]
  let save workflow = do
        _ <- execute connection "INSERT INTO journey_workflows(persona_id,document) VALUES (?,?) ON CONFLICT(persona_id) DO UPDATE SET document=EXCLUDED.document,updated_at=now()" (selectedPersonaId user,PG.Aeson workflow)
        pure workflow
      restart = throwIO (CorruptData "Saved encounter needs repair; no journey data has been changed")
      castingValid = case rawCasting of
        Nothing -> True
        Just (PG.Aeson value) -> case fromJSON value :: Result Casting.CastingState of Success _ -> True; _ -> False
  if not castingValid then restart else case rows of
    [Only (PG.Aeson value)] -> case fromJSON value of
      Success workflow | validWorkflow current workflow -> pure workflow
      _ -> restart
    [] -> do
      game <- loadGameView connection domain user
      case gameCasting game of
        Just casting | Casting.result casting == Nothing && Casting.stateId casting > 0 -> throwIO (Conflict "Finish the existing prototype casting at /?prototype before starting this journey interface")
        _ -> save ((initialWorkflow current previous) {workflowQuestion = maybe "" questionText (gameQuestion game)})
    _ -> restart

transition :: Connection -> DomainData -> User -> Workflow -> JourneyCommand -> IO Workflow
transition connection domain user workflow command = case commandAction command of
  "question" -> do
    game <- loadGameView connection domain user
    let journey = gameJourney game
    pure workflow {workflowStage = "question", workflowQuestion = fromMaybe (workflowQuestion workflow) (commandText command), workflowFrom = journeyCurrentStateId journey, workflowPrevious = journeyPreviousStateId journey}
  "tile-note" -> do
    _ <- execute connection "UPDATE journey_workflows SET tile_note=? WHERE persona_id=?" (fromMaybe "" (commandText command), selectedPersonaId user)
    pure workflow
  "personal-question" -> do
    let text = T.strip (fromMaybe "" (commandText command))
    if T.null text then throwIO (InvalidInput "Enter your enduring personal question before saving") else pure ()
    _ <- execute connection "INSERT INTO persona_diaries(persona_id,personal_question) VALUES (?,?) ON CONFLICT(persona_id) DO UPDATE SET personal_question=EXCLUDED.personal_question" (selectedPersonaId user,text)
    pure workflow
  "diary-bookmark" -> do
    _ <- execute connection "INSERT INTO persona_diaries(persona_id,bookmark) VALUES (?,?) ON CONFLICT(persona_id) DO UPDATE SET bookmark=EXCLUDED.bookmark" (selectedPersonaId user, PG.Aeson (fromMaybe Null (commandVisual command)))
    pure workflow
  "diary-delete" -> do
    ident <- maybe (throwIO (InvalidInput "A diary entry is required")) pure (commandVisual command >>= parseMaybe (withObject "diary" (.: "entryId")))
    changed <- execute connection "DELETE FROM diary_entries WHERE id=? AND persona_id=?" (ident :: Int,selectedPersonaId user)
    if changed /= 1 then throwIO (NotFound "Diary entry") else pure workflow
  "reflection-add" -> do
    let text = T.strip (fromMaybe "" (commandText command))
    if T.null text then throwIO (InvalidInput "Write a reflection before saving") else pure ()
    event <- maybe (pure Nothing) pure (commandVisual command >>= parseMaybe (withObject "reflection" (.: "eventId")))
    case event of
      Just ident -> do
        owned <- query connection "SELECT e.id FROM game_events e JOIN game_sessions s ON s.id=e.game_session_id WHERE e.id=? AND s.persona_id=?" (ident :: Int,selectedPersonaId user) :: IO [Only Int]
        if null owned then throwIO (NotFound "Reading") else pure ()
      Nothing -> pure ()
    let position = fromMaybe (workflowFrom workflow) (commandVisual command >>= parseMaybe (withObject "reflection" (.: "position")))
    if position < 0 || position > 72 then throwIO (InvalidInput "Unknown Leela tile") else pure ()
    _ <- execute connection "INSERT INTO diary_entries(persona_id,position,reflection,event_id) VALUES (?,?,?,?)" (selectedPersonaId user,position :: Int,text,event :: Maybe Int)
    pure workflow
  "diary-new" -> do
    _ <- execute connection "INSERT INTO diary_entries(persona_id,position) VALUES (?,?)" (selectedPersonaId user,workflowFrom workflow)
    pure workflow
  "diary-save" -> do
    ident <- maybe (throwIO (InvalidInput "A diary entry is required")) pure (commandVisual command >>= parseMaybe (withObject "diary" (.: "entryId")))
    reflection <- maybe (pure False) pure (commandVisual command >>= parseMaybe (withObject "diary" (.: "reflection")))
    changed <- if reflection
      then execute connection "UPDATE diary_entries SET reflection=?,updated_at=now() WHERE id=? AND persona_id=?" (fromMaybe "" (commandText command),ident :: Int,selectedPersonaId user)
      else execute connection "UPDATE diary_entries SET question=?,updated_at=now() WHERE id=? AND persona_id=?" (fromMaybe "" (commandText command),ident :: Int,selectedPersonaId user)
    if changed /= 1 then throwIO (NotFound "Diary entry") else pure workflow
  "entry-note" -> editEntry False
  "entry-reflection" -> editEntry True
  "suggest" -> do
    game <- loadGameView connection domain user
    proposals <- query connection "SELECT c.response FROM contemplations c JOIN game_events e ON e.id=c.game_event_id WHERE e.game_session_id=? ORDER BY e.id DESC LIMIT 1" (Only (journeySessionId (gameJourney game))) :: IO [Only (PG.Aeson ContemplationResponse)]
    text <- case proposals of
      [Only (PG.Aeson response)] -> case contemplationQuestions response of q:_ -> pure q; [] -> throwIO (Conflict "No suggested question is available yet")
      _ -> throwIO (Conflict "Request an interpretation of a completed encounter first, or write your own question")
    _ <- execute connection "INSERT INTO persona_questions(persona_id,journey_id,ai_proposed_text,contextual_basis) SELECT ?,?,?,jsonb_build_object('persona',document,'source','previous contemplation','workflow',?::jsonb) FROM personas WHERE id=?" (selectedPersonaId user,journeySessionId (gameJourney game),text,PG.Aeson workflow,selectedPersonaId user)
    pure workflow {workflowQuestion=text}
  "draft" -> do
    let text = fromMaybe "" (commandText command)
    _ <- execute connection "UPDATE persona_questions SET player_final_text=? WHERE id=(SELECT id FROM persona_questions WHERE persona_id=? AND finalized_at IS NULL ORDER BY id DESC LIMIT 1)" (text,selectedPersonaId user)
    pure workflow {workflowQuestion=text}
  "begin" -> do
      if transitionAt (workflowFrom workflow) /= Nothing then throwIO (Conflict "Follow the vortex before beginning another casting") else pure ()
      game <- loadGameView connection domain user
      -- New clients send an optional annotation; legacy clients retain their saved draft.
      enduringRows <- query connection "SELECT personal_question FROM persona_diaries WHERE persona_id=?" (Only (selectedPersonaId user)) :: IO [Only T.Text]
      let enduring = case enduringRows of [Only value] -> value; _ -> workflowQuestion workflow
          annotation = T.strip (fromMaybe "" (commandText command))
          actualQuestion = case commandText command of
            Nothing -> workflowQuestion workflow
            Just _ -> if T.null annotation then enduring else annotation
          questionContext = case commandText command of
            Nothing -> Null
            Just _ -> object ["annotation" .= annotation, "enduringQuestion" .= enduring]
      if commandText command /= Nothing && T.null (T.strip actualQuestion) then throwIO (InvalidInput "Save your enduring question before casting") else pure ()
      _ <- execute connection "UPDATE journey_workflows SET casting_question_context=? WHERE persona_id=?" (PG.Aeson questionContext,selectedPersonaId user)
      finalized <- execute connection "UPDATE persona_questions SET player_final_text=?,finalized_at=now() WHERE id=(SELECT id FROM persona_questions WHERE persona_id=? AND finalized_at IS NULL ORDER BY id DESC LIMIT 1)" (actualQuestion,selectedPersonaId user)
      if finalized > 0 then pure () else do
        _ <- execute connection "INSERT INTO persona_questions(persona_id,journey_id,player_final_text,contextual_basis,finalized_at) VALUES (?,?,?,jsonb_build_object('workflow',?::jsonb),now())" (selectedPersonaId user,journeySessionId (gameJourney game),actualQuestion,PG.Aeson workflow)
        pure ()
      casting <- freshCastingState
      pure workflow {workflowQuestion = actualQuestion, workflowStage = "casting", workflowCasting = Just casting, workflowVisual = Nothing, workflowEventId = Nothing, workflowJournal = ""}
  "next" -> do
    casting <- requireCasting workflow
    if Casting.result casting /= Nothing then throwIO (Conflict "Casting is already complete") else pure ()
    let advanced = Casting.nextCastingState casting
    pure workflow {workflowCasting = Just advanced}
  "line" -> do
    casting <- requireCasting workflow
    if Casting.result casting /= Nothing then throwIO (Conflict "Casting is already complete") else pure ()
    let advanced = Casting.nextCastingLine casting
    pure workflow {workflowCasting = Just advanced, workflowVisual = Nothing}
  "visual" -> do
    casting <- requireCasting workflow
    visual <- maybe (throwIO (InvalidInput "Visual snapshot is required")) pure (commandVisual command)
    let supplied = case visual of Object value -> KM.lookup "engine" value; _ -> Nothing
    case supplied of
      Just value | Success casting == fromJSON value -> pure workflow {workflowVisual = Just visual}
      _ -> throwIO (Conflict "Visual snapshot does not match the saved casting")
  "result" -> do
    casting <- requireCasting workflow
    result <- maybe (throwIO (Conflict "Complete all six lines first")) pure (Casting.result casting)
    game <- loadGameView connection domain user
    let destination = castingLanding (workflowFrom workflow) result
    rows <- query connection "INSERT INTO game_events (game_session_id, from_state_id, to_state_id, question, journal, casting_result, raw_casting, previous_state_id) VALUES (?, ?, ?, ?, '', ?, ?, ?) RETURNING id" (journeySessionId (gameJourney game), workflowFrom workflow, destination, workflowQuestion workflow, PG.Aeson result, PG.Aeson casting, workflowPrevious workflow) :: IO [Only Int]
    case rows of
      [Only eventId] -> do
        _ <- execute connection "UPDATE game_events SET tile_note=w.tile_note, cast_note_snapshot=w.cast_note_snapshot, casting_question_context=w.casting_question_context FROM journey_workflows w WHERE w.persona_id=? AND game_events.id=?" (selectedPersonaId user, eventId)
        -- Reflections carry an explicit event association at creation.
        Analytics.recordEvent connection (userId user) "cast" (Just eventId)
        _ <- execute connection "UPDATE persona_questions SET event_id=? WHERE id=(SELECT id FROM persona_questions WHERE persona_id=? AND finalized_at IS NOT NULL AND event_id IS NULL ORDER BY id DESC LIMIT 1)" (eventId,selectedPersonaId user)
        pure workflow {workflowStage = "result", workflowEventId = Just eventId}
      _ -> throwIO (CorruptData "Could not record casting")
  "interpretation" -> pure workflow {workflowStage = "interpretation"}
  "reflection" -> do
    eventId <- maybe (throwIO (Conflict "No completed encounter")) pure (workflowEventId workflow)
    rows <- query connection "SELECT EXISTS (SELECT 1 FROM contemplations WHERE game_event_id = ?)" (Only eventId) :: IO [Only Bool]
    aiEnabled <- readingAIAllowed connection user
    if rows == [Only True] || not aiEnabled then pure workflow {workflowStage = "reflection"}
      else throwIO (Conflict "Read the interpretation before continuing to your reflection. Retry the interpretation if it did not finish.")
  "journal" -> saveReflection connection workflow (fromMaybe "" (commandText command))
  "movement" -> do
    saved <- saveReflection connection workflow (fromMaybe (workflowJournal workflow) (commandText command))
    pure saved {workflowStage = "movement"}
  "acknowledge" -> do
    Analytics.recordEvent connection (userId user) "move" (workflowEventId workflow)
    casting <- requireCasting workflow
    result <- maybe (throwIO (Conflict "No completed casting")) pure (Casting.result casting)
    let origin = workflowFrom workflow
        landing = castingLanding origin result
        waiting = castingTransition origin result /= Nothing
    _ <- execute connection "UPDATE game_sessions SET previous_state_id = ?, current_state_id = ?, casting = ?, updated_at = now() WHERE persona_id = ?" (origin, landing, PG.Aeson casting, selectedPersonaId user)
    _ <- execute connection "UPDATE game_events SET to_state_id = ?, acknowledged_at=now() WHERE id = ? AND game_session_id = (SELECT id FROM game_sessions WHERE persona_id = ?)" (landing, workflowEventId workflow, selectedPersonaId user)
    pure $ if waiting
      then (initialWorkflow landing (Just origin)) {workflowStage="vortex",workflowCasting=Just casting,workflowEventId=workflowEventId workflow,workflowJournal=workflowJournal workflow}
      else initialWorkflow landing (Just origin)
  "vortex" -> do
    (_, destination) <- maybe (throwIO (Conflict "There is no outgoing vortex on the current tile")) pure (transitionAt (workflowFrom workflow))
    _ <- execute connection "INSERT INTO vortex_travels(persona_id,game_event_id,from_state_id,to_state_id) VALUES (?,?,?,?)" (selectedPersonaId user,if workflowStage workflow == "vortex" then workflowEventId workflow else Nothing,workflowFrom workflow,destination)
    _ <- execute connection "UPDATE game_sessions SET previous_state_id=?,current_state_id=?,updated_at=now() WHERE persona_id=?" (workflowFrom workflow,destination,selectedPersonaId user)
    -- Only this pending encounter is completed. Legacy completed histories stay
    -- untouched when an old saved position happens to be a vortex origin.
    if workflowStage workflow == "vortex" then do
      changed <- execute connection "UPDATE game_events SET to_state_id=? WHERE id=? AND game_session_id=(SELECT id FROM game_sessions WHERE persona_id=?) AND acknowledged_at IS NOT NULL" (destination,workflowEventId workflow,selectedPersonaId user)
      if changed /= 1 then throwIO (CorruptData "The pending vortex has no acknowledged landing") else pure ()
    else pure ()
    pure (initialWorkflow destination (Just (workflowFrom workflow)))
  _ -> throwIO (InvalidInput "Unknown journey command")
  where
    editEntry reflection = do
      eventId <- case commandVisual command >>= parseMaybe (withObject "entry" (.: "eventId")) of
        Just ident -> pure (ident :: Int)
        Nothing -> throwIO (InvalidInput "A journey entry is required")
      let body = fromMaybe "" (commandText command)
      changed <- if reflection
        then execute connection "UPDATE game_events e SET journal=? FROM game_sessions s WHERE e.id=? AND e.game_session_id=s.id AND s.persona_id=?" (body,eventId,selectedPersonaId user)
        else execute connection "UPDATE game_events e SET tile_note=? FROM game_sessions s WHERE e.id=? AND e.game_session_id=s.id AND s.persona_id=?" (body,eventId,selectedPersonaId user)
      if changed /= 1 then throwIO (Conflict "Journey entry is unavailable") else
        pure (if reflection && workflowEventId workflow == Just eventId then workflow {workflowJournal=body} else workflow)

saveReflection :: Connection -> Workflow -> T.Text -> IO Workflow
saveReflection connection workflow body = do
  eventId <- maybe (throwIO (Conflict "No event to reflect on")) pure (workflowEventId workflow)
  _ <- execute connection "UPDATE game_events SET journal = ? WHERE id = ?" (body, eventId)
  pure workflow {workflowJournal = body}

requireCasting :: Workflow -> IO Casting.CastingState
requireCasting = maybe (throwIO (Conflict "Begin a casting first")) pure . workflowCasting

projection :: Connection -> DomainData -> User -> Workflow -> IO Value
projection connection domain user workflow = do
  game <- loadGameView connection domain user
  advice <- query connection "SELECT response FROM contemplations WHERE game_event_id = ?" (Only (workflowEventId workflow)) :: IO [Only (PG.Aeson Value)]
  history <- query connection "SELECT jsonb_build_object('eventId', e.id, 'from', e.from_state_id, 'to', e.to_state_id, 'question', e.question, 'castingQuestionContext', e.casting_question_context, 'tileNote', e.tile_note, 'journal', e.journal, 'casting', e.casting_result, 'rawCasting', e.raw_casting, 'createdAt', e.created_at, 'interpretation', c.response, 'completed', (e.acknowledged_at IS NOT NULL OR e.id IS DISTINCT FROM ?)) FROM game_events e LEFT JOIN contemplations c ON c.game_event_id = e.id WHERE e.game_session_id = ? ORDER BY e.id DESC" (workflowEventId workflow, journeySessionId (gameJourney game)) :: IO [Only (PG.Aeson Value)]
  notes <- query connection "SELECT tile_note FROM journey_workflows WHERE persona_id=?" (Only (selectedPersonaId user)) :: IO [Only T.Text]
  questions <- query connection "SELECT to_jsonb(q) FROM persona_questions q WHERE persona_id=? ORDER BY id DESC" (Only (selectedPersonaId user)) :: IO [Only (PG.Aeson Value)]
  diary <- query connection "SELECT to_jsonb(d) FROM persona_diaries d WHERE persona_id=?" (Only (selectedPersonaId user)) :: IO [Only (PG.Aeson Value)]
  entries <- query connection "SELECT to_jsonb(d) FROM diary_entries d WHERE persona_id=? ORDER BY id DESC" (Only (selectedPersonaId user)) :: IO [Only (PG.Aeson Value)]
  travels <- query connection "SELECT to_jsonb(v) FROM vortex_travels v WHERE persona_id=? ORDER BY id DESC" (Only (selectedPersonaId user)) :: IO [Only (PG.Aeson Value)]
  let result = if workflowStage workflow == "vortex" then Nothing else workflowCasting workflow >>= Casting.result
      movement = fmap (\casting -> object ["amount" .= movementAmount (workflowFrom workflow) casting, "from" .= resolveState domain (workflowFrom workflow), "landing" .= resolveState domain (castingLanding (workflowFrom workflow) casting), "final" .= resolveState domain (applyCastingMovement (workflowFrom workflow) casting), "consequence" .= fmap (transitionName . fst) (castingTransition (workflowFrom workflow) casting)]) result
  aiEnabled <- readingAIAllowed connection user
  pure $ object
    [ "aiConsent" .= aiEnabled
    , "vortexHistory" .= [value | Only (PG.Aeson value) <- travels]
    , "diary" .= (case diary of [Only (PG.Aeson value)] -> value; _ -> object [])
    , "diaryEntries" .= [value | Only (PG.Aeson value) <- entries]
    , "tileNote" .= case notes of [Only note] -> note; _ -> ("" :: T.Text)
    , "workflow" .= workflow, "game" .= gameProjection game
    , "fromState" .= resolveState domain (workflowFrom workflow)
    , "previousState" .= fmap (resolveState domain) (if workflowStage workflow == "progress" then journeyPreviousStateId (gameJourney game) else workflowPrevious workflow)
    , "interpretation" .= case advice of [Only (PG.Aeson value)] -> Just value; _ -> Nothing
    , "vortex" .= (if workflowStage workflow `elem` ["progress","question","vortex"] then
        fmap (\(kind,target) -> object ["kind" .= transitionName kind,"from" .= resolveState domain (workflowFrom workflow),"destination" .= resolveState domain target]) (transitionAt (workflowFrom workflow)) else Nothing)
    , "movement" .= movement
    , "questions" .= [value | Only (PG.Aeson value) <- questions]
    , "history" .= [historyProjection value | Only (PG.Aeson value) <- history]
    , "terminal" .= False
    , "topologyAvailable" .= True
    ]

transitionName :: BoardTransition -> T.Text
transitionName Snake = "snake"
transitionName Ladder = "ladder"

-- Add engine-owned previews without changing the shared Leela identity type.
gameProjection :: GameView -> Value
gameProjection game = case toJSON game of
  Object fields -> Object (KM.insert "gameAccessibleStates" (toJSON (map preview (gameAccessibleStates game))) fields)
  value -> value
  where
    preview state = case (toJSON state, transitionAt (stateId state)) of
      (Object fields, Just (kind, target)) -> Object
        (KM.insert "consequence" (toJSON (transitionName kind)) (KM.insert "finalStateId" (toJSON target) fields))
      (value, _) -> value

-- Preserve the engine's landing as well as the final vortex destination, so
-- visiting a transition origin unlocks it without deriving movement in JS.
historyProjection :: Value -> Value
historyProjection value@(Object fields) = case parseMaybe (withObject "history" (\obj -> (,) <$> obj .: "from" <*> obj .: "casting")) value of
  Just (origin, casting) -> Object (KM.insert "landing" (toJSON (castingLanding origin casting)) fields)
  Nothing -> value
historyProjection value = value
