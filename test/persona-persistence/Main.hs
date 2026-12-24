{-# LANGUAGE OverloadedStrings #-}
module Main (main) where
import Control.Exception (SomeException, bracket, finally, try, throwIO)
import Control.Concurrent (forkIO, newEmptyMVar, putMVar, takeMVar, threadDelay)
import Data.IORef (newIORef, atomicModifyIORef', readIORef, modifyIORef', writeIORef)
import Interpretation.ContemplationModel (ContemplationModel(..))
import Control.Monad (unless, foldM, forM_)
import qualified Data.ByteString.Char8 as B
import qualified Data.ByteString.Lazy.Char8 as LBS
import qualified Data.Text as T
import Data.Time (UTCTime, defaultTimeLocale, parseTimeM)
import Data.Time.Clock.POSIX (getPOSIXTime)
import Database.PostgreSQL.Simple
import Data.String (fromString)
import qualified Database.PostgreSQL.Simple.Newtypes as PG
import Data.Aeson.Types (parseMaybe)
import Data.Aeson (withObject, (.:), encode, toJSON, Value (..), fromJSON, Result (..), object, (.=))
import qualified Data.Aeson.KeyMap as KM
import Domain.Contemplation (ContemplationContext (..), ContemplationResponse (..), ContemplationView, ModelResult(..))
import Domain.Game
import Domain.Journey
import Domain.Reference
import qualified Persistence.Reference as R
import Domain.Persona
import Domain.Types (LeelaState (..))
import Domain.Loading (loadDomainData)
import qualified Engine.Casting as Casting
import Engine.Game (boardTransitions, transitionAt)
import Persistence.Postgres
import qualified Persistence.Persona as P
import qualified Persistence.Journey as J
import qualified API.Server as API
import Domain.StateView (loadStateCatalog)
import qualified Data.Text.Encoding as TE
import Data.ByteString.Builder (toLazyByteString)
import Network.HTTP.Types (status200, status404, status409, status500)
import Network.Wai (defaultRequest, Request(..), responseLBS, responseToStream)
import Network.Wai.Internal (ResponseReceived(..))
import System.Environment (lookupEnv)

main :: IO ()
main = do
  configured <- lookupEnv "TAO_PERSONA_TEST_DB"
  case configured of
    Nothing -> putStrLn "SKIP PostgreSQL persona acceptance: set TAO_PERSONA_TEST_DB to a disposable PostgreSQL connection string"
    Just raw -> do
      stamp <- round . (*1000000) <$> getPOSIXTime :: IO Integer
      let schema = "persona_test_" ++ show stamp
          scoped = if "postgres" `T.isPrefixOf` T.pack raw
            then raw ++ (if '?' `elem` raw then "&" else "?") ++ "options=-csearch_path%3D" ++ schema
            else raw ++ " options='-c search_path=" ++ schema ++ "'"
          store = newStore (B.pack scoped)
      bracket (connectPostgreSQL (B.pack raw)) close $ \admin -> do
        _ <- execute_ admin (fromString ("CREATE SCHEMA " ++ schema))
        acceptance store `finally` execute_ admin (fromString ("DROP SCHEMA " ++ schema ++ " CASCADE"))

acceptance :: Store -> IO ()
acceptance store = do
  domain <- loadDomainData "data" >>= either (fail . show) pure
  migrate store
  migrate store
  library <- loadReferenceLibrary "data/references/library.json" >>= either fail pure
  withStore store $ \connection -> do
    R.installReferenceLibrary connection library
    R.installReferenceLibrary connection library
    [Only hexCount] <- query_ connection "SELECT count(*) FROM reference_hexagrams" :: IO [Only Int]
    assert "reference installation is idempotent and contains all 64 hexagrams" (hexCount == 64)
    [Only passageCount] <- query_ connection "SELECT count(*) FROM reference_passages" :: IO [Only Int]
    assert "bilingual Taoist passage installation is idempotent" (passageCount == 6)
    (version, state, hexes, background) <- R.loadCastingReferences connection 72 0 63
    assert "stored reference selection is bounded and source backed" (version == referenceVersion library && stateId state == 72 && length hexes == 2 && length background == 7)
    assert "database background matches the offline corpus" (background == referenceBackground library 72)

  -- Registration must round-trip through the same stored hash on later login.
  let credentials = AuthRequest "  Returning_Player  " "known-test-password" Nothing Nothing
  registered <- register store credentials
  loggedIn <- login store (AuthRequest "returning_player" "known-test-password" Nothing Nothing)
  assert "registered Player can log in with a persisted password" (userId (authUser registered) == userId (authUser loggedIn))
  invalid <- try (login store (AuthRequest "returning_player" "incorrect-test-password" Nothing Nothing)) :: IO (Either StoreError AuthResponse)
  assert "incorrect passwords are rejected" (invalid == Left InvalidCredentials)
  duplicate <- try (register store credentials) :: IO (Either StoreError AuthResponse)
  assert "duplicate registration is rejected independently of login" (duplicate == Left UsernameTaken)
  verified <- authenticate store (authToken loggedIn)
  assert "login token authenticates the same Player" (userId verified == userId (authUser registered))
  expired <- try (authenticate store "missing-session") :: IO (Either StoreError User)
  assert "expired session is distinct from incorrect credentials" (expired == Left InvalidSession)
  let owner = verified
  empty <- P.listPersonas store owner
  assert "new account has no invented Personas" (null empty)
  let profile = [PersonaAttribute "sex" (String "Female") PlayerSpecified [],PersonaAttribute "age" (Number 62) PlayerSpecified [],PersonaAttribute "raceEthnicity" (String "Self-described heritage") PlayerSpecified [],PersonaAttribute "historicalPeriod" (String "Medieval period") PlayerSpecified []]
      draft = PersonaDraft "Constructed scholar" "elderly, fictional" profile "Additional information" Nothing Nothing
  a <- P.createPersona store owner draft
  assert "new persona creation date is ISO 8601" ((parseTimeM True defaultTimeLocale "%Y-%m-%dT%H:%M:%S%QZ" (T.unpack (personaCreatedAt a)) :: Maybe UTCTime) /= Nothing)
  case toJSON a of
    Object fields -> case fromJSON (Object (KM.delete "personaCreatedAt" (KM.delete "personaUpdatedAt" fields))) of
      Success legacy -> assert "legacy missing dates remain readable without invention" (personaCreatedAt legacy == "" && personaUpdatedAt legacy == "")
      Error err -> fail err
    _ -> fail "Expected persona object"
  oneLogin <- login store credentials
  oneUser <- authenticate store (authToken oneLogin)
  assert "login selects the only active persona" (userPersonaId oneUser == Just (personaId a))
  b <- P.createPersona store owner draft
  manyLogin <- login store credentials
  manyUser <- authenticate store (authToken manyLogin)
  assert "login with multiple personas requires an explicit selection" (userPersonaId manyUser == Nothing)
  migrate store
  stable <- P.listPersonas store owner
  assert "normal startup retains personas in the current schema" (length stable == 2)
  storedProfile <- P.getPersona store owner (personaId a)
  assert "structured Persona attributes and additional information persist" (personaInitialAttributes storedProfile==profile && personaContext storedProfile=="Additional information")
  assert "one Player can create multiple Personas" (personaId a/=personaId b && personaPlayerId a==personaPlayerId b)
  let ua=owner {userPersonaId=Just (personaId a)}; ub=owner {userPersonaId=Just (personaId b)}
  _ <- createQuestion store domain ua (QuestionRequest "A question")
  starts <- mapM (\_ -> newCasting store domain ua) ([1..8] :: [Int])
  assert "new prototype castings receive fresh seeds" (any ((/= gameCasting (head starts)) . gameCasting) (tail starts))
  ga <- getGameView store domain ua
  assert "loading a casting preserves its seed" (gameCasting ga == gameCasting (last starts))
  let complete=until ((/=Nothing) . Casting.result) Casting.nextCastingState Casting.initialCastingState
  case (gameQuestion ga,Casting.result complete) of
    (Just q,Just r) -> withStore store $ \c -> completeCasting c (gameJourney ga) q complete r
    _ -> fail "Fixture casting did not complete"
  after <- getGameView store domain ua
  _ <- saveJournal store domain ua (gameEventId (head (gameHistory after))) (JournalRequest "A private journal")
  untouched <- getGameView store domain ub
  assert "independent board positions" (journeyCurrentStateId (gameJourney untouched)==0)
  assert "independent casting histories" (gameCasting untouched==Nothing && null (gameHistory untouched))
  assert "independent questions and journals" (gameQuestion untouched==Nothing && null (gameHistory untouched))
  edited <- P.updatePersona store owner (personaId a) draft {draftDescription="changed",draftRevision=Just 0}
  sibling <- P.getPersona store owner (personaId b)
  assert "editing A leaves B unchanged" (sibling==b && personaInitialDescription edited==personaDescription a)
  denied <- try (P.getPersona store (User 999 "unrelated" Nothing) (personaId a)) :: IO (Either StoreError Persona)
  assert "another Player cannot read the Persona" (case denied of Left (NotFound _) -> True; _ -> False)
  evidence <- P.recordEvidence store owner (personaId a) "uncertainty" (Evidence "question:1" AIInferred "question:1" 0.5 True "2026-09-23")
  assert "inferred evidence is persisted separately from initial context" (not (null (personaThemes evidence)) && personaInitialDescription evidence==personaDescription a)
  rejected <- P.rejectTheme store owner (personaId a) "uncertainty"
  audit <- P.personaHistory store owner (personaId a)
  assert "Player can reject inferred themes while audit remains" (null (personaThemes rejected) && not (null audit))
  -- A previous model response supplies a proposal; edits must not replace it.
  let readingEventId = gameEventId (head (gameHistory after))
  preferences <- getAccountPreferences store ua
  assert "existing and legacy registrations default to no AI consent" (preferences == AccountPreferences False)
  blockedCalls <- newIORef (0 :: Int)
  let blockedModel = ContemplationModel (\_ -> do
        _ <- atomicModifyIORef' blockedCalls (\n -> (n+1,n+1))
        fail "An opted-out request reached the provider")
  blocked <- try (contemplateEvent store domain blockedModel ua readingEventId) :: IO (Either StoreError ContemplationView)
  blockedCount <- readIORef blockedCalls
  assert "AI opt-out rejects provider calls on the server" (blockedCount==0 && case blocked of Left (Conflict _) -> True; _ -> False)
  _ <- setAccountPreferences store ua (AccountPreferences True)
  calls <- newIORef (0 :: Int)
  entered <- newEmptyMVar
  release <- newEmptyMVar
  first <- newEmptyMVar
  second <- newEmptyMVar
  let response = ContemplationResponse "context" "primary" [] "change" [] ["AI proposed question"]
      model = ContemplationModel $ \_ -> do
        n <- atomicModifyIORef' calls (\count -> (count+1,count+1))
        if n == 1 then putMVar entered () >> takeMVar release else pure ()
        pure (ModelResult response "fixture" "fixture" 0 0 0 0 0)
      request slot = do
        outcome <- try (contemplateEvent store domain model ua readingEventId) :: IO (Either SomeException ContemplationView)
        putMVar slot outcome
      awaitContender remaining = do
        [Only waiting] <- withStore store (\c -> query c "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype='advisory' AND classid=1818584429 AND objid=? AND NOT granted)" (Only (userId ua))) :: IO [Only Bool]
        count <- readIORef calls
        if waiting || count > 1 then pure () else if remaining == (0 :: Int)
          then fail "Concurrent reading request never reached the provider or its event lock"
          else threadDelay 10000 >> awaitContender (remaining-1)
  _ <- forkIO (request first)
  takeMVar entered
  _ <- forkIO (request second)
  awaitContender 200
  putMVar release ()
  aReading <- takeMVar first >>= either throwIO pure
  bReading <- takeMVar second >>= either throwIO pure
  _ <- contemplateEvent store domain model ua readingEventId
  count <- readIORef calls
  assert "concurrent reading requests and reload reuse one persisted provider result" (count==1 && aReading==bReading)
  _ <- setAccountPreferences store ua (AccountPreferences False)
  _ <- contemplateEvent store domain blockedModel ua readingEventId
  cachedCalls <- readIORef blockedCalls
  assert "revoked consent still permits reopening a saved reading without IO" (cachedCalls==0)
  _ <- setAccountPreferences store ua (AccountPreferences True)
  initial <- J.getJourney store domain ua
  _ <- J.getJourney store domain ua
  _ <- J.getJourney store domain ua
  withStore store $ \c -> do
    [Only count] <- query c "SELECT count(*) FROM diary_entries WHERE persona_id=?" (Only (personaId a)) :: IO [Only Int]
    assert "opening a diary never creates an entry" (count == 0)
  enduring <- J.commandJourney store domain ua (JourneyCommand (revision initial) (userPersonaId ua) "personal-question" (Just "What endures?") Nothing)
  bookmarked <- J.commandJourney store domain ua (JourneyCommand (revision enduring) (userPersonaId ua) "diary-bookmark" Nothing (Just (object ["entryId" .= (7::Int), "scroll" .= (240::Int)])))
  assert "question and bookmark survive reload independently of game state" . (== bookmarked) =<< J.getJourney store domain ua
  reflected <- J.commandJourney store domain ua (JourneyCommand (revision bookmarked) (userPersonaId ua) "reflection-add" (Just "A deliberate reflection") Nothing)
  withStore store $ \c -> do
    [(ident,text)] <- query c "SELECT id,reflection FROM diary_entries WHERE persona_id=?" (Only (personaId a)) :: IO [(Int,T.Text)]
    assert "intentional reflection is persisted once" (text == "A deliberate reflection")
    _ <- J.commandJourney store domain ua (JourneyCommand (revision reflected) (userPersonaId ua) "diary-delete" Nothing (Just (object ["entryId" .= ident])))
    [Only count] <- query c "SELECT count(*) FROM diary_entries WHERE persona_id=?" (Only (personaId a)) :: IO [Only Int]
    assert "individual deletion preserves persona and question" (count == 0)
  initial <- J.getJourney store domain ua
  questioning <- J.commandJourney store domain ua (JourneyCommand (revision initial) (userPersonaId ua) "question" Nothing Nothing)
  suggested <- J.commandJourney store domain ua (JourneyCommand (revision questioning) (userPersonaId ua) "suggest" Nothing Nothing)
  drafted <- J.commandJourney store domain ua (JourneyCommand (revision suggested) (userPersonaId ua) "draft" (Just "Player replacement") Nothing)
  begun <- J.commandJourney store domain ua (JourneyCommand (revision drafted) (userPersonaId ua) "begin" Nothing Nothing)
  resumed <- J.getJourney store domain ua
  assert "reloading a journey preserves the casting" (begun == resumed)
  stored <- withStore store $ \c -> query c "SELECT ai_proposed_text,player_final_text,finalized_at IS NOT NULL FROM persona_questions WHERE persona_id=? ORDER BY id DESC LIMIT 1" (Only (personaId a)) :: IO [(T.Text,T.Text,Bool)]
  assert "AI proposal and final Player question both survive" (stored==[("AI proposed question","Player replacement",True)])
  mismatch <- try (J.commandJourney store domain ub (JourneyCommand 0 (userPersonaId ua) "question" Nothing Nothing)) :: IO (Either StoreError Value)
  assert "stale Persona selection cannot retarget a command" (case mismatch of Left (Conflict _) -> True; _ -> False)
  _ <- P.archivePersona store owner (personaId a)
  retained <- getGameView store domain ub
  assert "archive preserves sibling journey and Player" (gameUser retained==ub && gameJourney retained==gameJourney untouched)
  rows <- withStore store $ \c -> query_ c "SELECT COUNT(*) FROM game_events" :: IO [Only Int]
  assert "archive retains historical events" (rows==[Only 1])
  -- Exercise pending encounters at deployment: acknowledgment, history and
  -- reload must agree on the endpoint, even if the event recorded the origin.
  mapM_ (\(origin,target) -> do
    persona <- P.createPersona store owner draft
    let player = owner {userPersonaId=Just (personaId persona)}
    game <- getGameView store domain player
    baseResult <- maybe (fail "Incomplete transition fixture") pure (Casting.result complete)
    let result = baseResult {Casting.lilaMoveSquares=1}
        casting = complete {Casting.result=Just result}
        from = origin - 1
    event <- withStore store $ \c -> do
      [Only eventId] <- query c "INSERT INTO game_events(game_session_id,from_state_id,to_state_id,question,journal,casting_result) VALUES(?,?,?,'transition test','',?) RETURNING id" (journeySessionId (gameJourney game),from,origin,PG.Aeson result)
      let workflow = (initialWorkflow from Nothing) {workflowStage="movement",workflowCasting=Just casting,workflowEventId=Just eventId}
      _ <- execute c "UPDATE game_sessions SET current_state_id=? WHERE persona_id=?" (from,personaId persona)
      _ <- execute c "INSERT INTO journey_workflows(persona_id,document) VALUES(?,?)" (personaId persona,PG.Aeson workflow)
      pure eventId
    pending <- J.getJourney store domain player
    let field key (Object fields) = maybe Null id (KM.lookup key fields)
        field _ _ = Null
    assert "movement projection distinguishes landing and final" (field "stateId" (field "landing" (field "movement" pending)) == Number (fromIntegral origin) && field "stateId" (field "final" (field "movement" pending)) == Number (fromIntegral target))
    acknowledged <- J.commandJourney store domain player (JourneyCommand (revision pending) (userPersonaId player) "acknowledge" Nothing Nothing)
    reloaded <- J.getJourney store domain player
    withStore store $ \c -> do
      counts <- query c "SELECT count(*) FROM usage_events WHERE kind='move' AND event_id=?" (Only event) :: IO [Only Int]
      assert "acknowledgment records exactly one completed move" (counts==[Only 1])
    assert "transition acknowledgment survives reload" (acknowledged==reloaded)
    assert "history retains the landed vortex origin for unlocking" (historyLanding reloaded==Just origin)
    landed <- getGameView store domain player
    assert "die stops at the vortex origin for exploration" (journeyCurrentStateId (gameJourney landed)==origin)
    beginBlocked <- try (J.commandJourney store domain player (JourneyCommand (revision reloaded) (userPersonaId player) "begin" Nothing Nothing)) :: IO (Either StoreError Value)
    assert "new casting is blocked while a vortex is pending" (case beginBlocked of Left (Conflict _) -> True; _ -> False)
    prototypeBlocked <- try (newCasting store domain player) :: IO (Either StoreError GameView)
    assert "prototype cannot bypass pending vortex" (case prototypeBlocked of Left (Conflict _) -> True; _ -> False)
    assert "destination does not itself have an outgoing vortex" (transitionAt target==Nothing)
    monkFacts <- P.monkContext store player
    let monkDestination = case fromJSON (field "game" monkFacts) :: Result [Value] of Success (g:_) -> field "destination" (field "vortex" g); _ -> Null
    assert "monk receives the pending vortex destination" (monkDestination==Number (fromIntegral target))
    followed <- J.commandJourney store domain player (JourneyCommand (revision reloaded) (userPersonaId player) "vortex" Nothing Nothing)
    resumed <- J.getJourney store domain player
    assert "vortex travel survives reload" (followed==resumed)
    duplicateTravel <- try (J.commandJourney store domain player (JourneyCommand (revision reloaded) (userPersonaId player) "vortex" Nothing Nothing)) :: IO (Either StoreError Value)
    assert "duplicate vortex click cannot apply twice" (case duplicateTravel of Left (Conflict _) -> True; _ -> False)
    withStore store $ \c -> do
      rows <- query c "SELECT from_state_id,to_state_id FROM vortex_travels WHERE persona_id=?" (Only (personaId persona)) :: IO [(Int,Int)]
      assert "one durable vortex travel records the actual endpoints" (rows==[(origin,target)])
    final <- getGameView store domain player
    assert "Persona rests at the snake or ladder endpoint" (journeyCurrentStateId (gameJourney final)==target)
    assert "pending history agrees with acknowledged destination" (any (\entry -> gameEventId entry==event && gameEventToStateId entry==target) (gameHistory final))
    repeated <- try (J.commandJourney store domain player (JourneyCommand (revision pending) (userPersonaId player) "acknowledge" Nothing Nothing)) :: IO (Either StoreError Value)
    assert "retry cannot apply the transition twice" (case repeated of Left (Conflict _) -> True; _ -> False)
    ) [(origin,target) | (origin,_,target) <- boardTransitions]
  legacy <- P.createPersona store owner draft
  let legacyUser=owner {userPersonaId=Just (personaId legacy)}
  withStore store $ \c -> do
    _ <- execute c "UPDATE game_sessions SET current_state_id=37 WHERE persona_id=?" (Only (personaId legacy))
    pure ()
  legacyWaiting <- J.getJourney store domain legacyUser
  legacyBegin <- try (J.commandJourney store domain legacyUser (JourneyCommand (revision legacyWaiting) (userPersonaId legacyUser) "begin" Nothing Nothing)) :: IO (Either StoreError Value)
  assert "old resting vortex origins cannot begin a new casting" (case legacyBegin of Left (Conflict _) -> True; _ -> False)
  legacyPrototype <- try (newCasting store domain legacyUser) :: IO (Either StoreError GameView)
  assert "prototype cannot cast from an old resting vortex origin" (case legacyPrototype of Left (Conflict _) -> True; _ -> False)
  legacyTravel <- J.commandJourney store domain legacyUser (JourneyCommand (revision legacyWaiting) (userPersonaId legacyUser) "vortex" Nothing Nothing)
  legacyPosition <- getGameView store domain legacyUser
  assert "old resting origins can follow their original vortex" (journeyCurrentStateId (gameJourney legacyPosition)==66)
  _ <- J.commandJourney store domain legacyUser (JourneyCommand (revision legacyTravel) (userPersonaId legacyUser) "begin" Nothing Nothing)
  withStore store $ \c -> do
    [Only visits] <- query c "SELECT count(*) FROM vortex_travels WHERE persona_id=? AND from_state_id=37 AND to_state_id=66" (Only (personaId legacy)) :: IO [Only Int]
    assert "legacy-origin visit remains durably unlocked after another casting begins" (visits==1)
  _ <- J.getJourney store domain ub
  -- Invalid board data is repaired independently of the login session.
  withStore store $ \c -> do
    _ <- execute c "UPDATE journey_workflows SET document=? WHERE persona_id=?" (PG.Aeson (String "obsolete workflow"),personaId b)
    _ <- execute c "UPDATE game_sessions SET current_state_id=37 WHERE persona_id=?" (Only (personaId b))
    pure ()
  incompatible <- try (J.getJourney store domain ub) :: IO (Either StoreError Value)
  assert "incompatible workflow reports repair without deleting data" (case incompatible of Left (CorruptData _) -> True; _ -> False)
  preserved <- getGameView store domain ub
  assert "incompatible workflow preserves position" (journeyCurrentStateId (gameJourney preserved)==37)
  withStore store $ \c -> do
    _ <- execute c "UPDATE journey_workflows SET document=? WHERE persona_id=?" (PG.Aeson (initialWorkflow 37 Nothing),personaId b)
    pure ()
  -- Exercise real engine casts for every off-board entry, including stillness.
  mapM_ (\count -> do
    entrant <- P.createPersona store owner draft
    let entrantUser=owner {userPersonaId=Just (personaId entrant)}
        cast=head [c | seed <- [1..10000], let c=iterate Casting.nextCastingLine (Casting.initialCastingStateWithSeed seed) !! 6, Just r <- [Casting.result c], Casting.numberChanging r==count]
        pending=(initialWorkflow 0 Nothing) {workflowStage="casting",workflowCasting=Just cast}
    initialEntry <- getGameView store domain entrantUser
    assert "new persona is off board" (journeyCurrentStateId (gameJourney initialEntry)==0)
    withStore store $ \c -> do
      _ <- execute c "INSERT INTO journey_workflows(persona_id,document) VALUES (?,?)" (personaId entrant,PG.Aeson pending)
      pure ()
    recorded <- J.commandJourney store domain entrantUser (JourneyCommand 0 (userPersonaId entrantUser) "result" Nothing Nothing)
    _ <- J.commandJourney store domain entrantUser (JourneyCommand (revision recorded) (userPersonaId entrantUser) "acknowledge" Nothing Nothing)
    entered <- getGameView store domain entrantUser
    assert ("first cast enters by changing count " ++ show count) (journeyCurrentStateId (gameJourney entered)==count)
    duplicateMove <- try (J.commandJourney store domain entrantUser (JourneyCommand (revision recorded) (userPersonaId entrantUser) "acknowledge" Nothing Nothing)) :: IO (Either StoreError Value)
    assert "entry cannot be applied twice" (case duplicateMove of Left (Conflict _) -> True; _ -> False)
    fresh <- J.getJourney store domain entrantUser
    secondCast <- J.commandJourney store domain entrantUser (JourneyCommand (revision fresh) (userPersonaId entrantUser) "begin" Nothing Nothing)
    assert "another casting on the same day is allowed without a question" (revision secondCast==revision fresh+1)
    ) [0..6]
  -- A note belongs to this encounter even when the same square is visited again.
  writer <- P.createPersona store owner draft
  let player = owner {userPersonaId=Just (personaId writer)}
      send state action body visual = J.commandJourney store domain player
        (JourneyCommand (revision state) (userPersonaId player) action body visual)
      workflowOf (Object fields) = case KM.lookup "workflow" fields of
        Just value -> case fromJSON value of Success workflow -> workflow; _ -> error "Invalid workflow"
        _ -> error "Missing workflow"
      workflowOf _ = error "Missing journey"
  start <- J.getJourney store domain player
  firstDiary <- send start "diary-new" Nothing Nothing
  entryId <- withStore store $ \c -> do
    [Only ident] <- query c "SELECT id FROM diary_entries WHERE persona_id=? ORDER BY id DESC LIMIT 1" (Only (personaId writer)) :: IO [Only Int]
    pure ident
  diaryQuestion <- send firstDiary "diary-save" (Just "Private optional question") (Just (object ["entryId" .= entryId,"reflection" .= False]))
  diaryReflection <- send diaryQuestion "diary-save" (Just "Private reflection") (Just (object ["entryId" .= entryId,"reflection" .= True]))
  diaryReload <- J.getJourney store domain player
  assert "independent diary entry survives navigation and reload" (diaryReload==diaryReflection)
  siblingStart <- J.getJourney store domain ub
  deniedEntry <- try (J.commandJourney store domain ub (JourneyCommand (revision siblingStart) (userPersonaId ub) "diary-save" (Just "forged") (Just (object ["entryId" .= entryId,"reflection" .= False])))) :: IO (Either StoreError Value)
  assert "diary edits cannot cross persona boundaries" (case deniedEntry of Left (NotFound _) -> True; _ -> False)
  noted <- send diaryReload "tile-note" (Just "Before casting") Nothing
  asked <- send noted "question" (Just "“I am,” before I become what I was.") Nothing
  begunBook <- send asked "begin" Nothing Nothing
  linesDone <- foldM (\state _ -> send state "line" Nothing Nothing) begunBook ([1..6] :: [Int])
  castBook <- send linesDone "result" Nothing Nothing
  eventId <- maybe (fail "Missing book entry") pure (workflowEventId (workflowOf castBook))
  withStore store $ \c -> do
    [Only associated] <- query c "SELECT event_id FROM diary_entries WHERE id=?" (Only entryId) :: IO [Only (Maybe Int)]
    assert "broad diary reflection is not attached to an unrelated future casting" (associated==Nothing)
  let target = Just (object ["eventId" .= eventId])
  changed <- send castBook "entry-note" (Just "Edited after casting") target
  reflected <- send changed "entry-reflection" (Just "A separate reflection") target
  privateContext <- P.monkContext store player
  let contextWire=LBS.unpack (encode privateContext)
  assert "monk gets casting facts and persona context" (all (\value -> T.pack value `T.isInfixOf` T.pack contextWire) ["primaryBinaryValue","changingLines","Constructed scholar"])
  assert "monk excludes independent diary and event prose" (all (\value -> not (T.pack value `T.isInfixOf` T.pack contextWire)) ["Private optional question","Private reflection","Edited after casting","A separate reflection","Before casting"])
  deniedContext <- try (P.monkContext store (User 999 "unrelated" (Just (personaId writer)))) :: IO (Either StoreError Value)
  assert "monk context rejects another account’s persona" (case deniedContext of Left (NotFound _) -> True; _ -> False)
  let scene = object ["view" .= object ["tileId" .= (32 :: Int),"eventId" .= eventId]]
  P.saveMonkExchange store player scene "What does this mean?" "A labeled test reflection."
  savedConversation <- P.monkExchanges store player
  assert "monk exchange persists for its persona" ("A labeled test reflection." `T.isInfixOf` T.pack (LBS.unpack (encode savedConversation)))
  siblingConversation <- P.monkExchanges store ub
  assert "monk conversations are isolated between personas" (not ("A labeled test reflection." `T.isInfixOf` T.pack (LBS.unpack (encode siblingConversation))))
  deniedConversation <- try (P.monkExchanges store (User 999 "unrelated" (Just (personaId writer)))) :: IO (Either StoreError Value)
  assert "another account cannot retrieve monk conversations" (case deniedConversation of Left (NotFound _) -> True; _ -> False)
  deniedSave <- try (P.saveMonkExchange store (User 999 "unrelated" (Just (personaId writer))) scene "Forged" "Wrong owner") :: IO (Either StoreError ())
  assert "another account cannot save monk conversations" (case deniedSave of Left (NotFound _) -> True; _ -> False)
  catalog <- loadStateCatalog "data/state-views.json" >>= either fail pure
  beforeConsent <- getAccountPreferences store player
  _ <- setAccountPreferences store player (AccountPreferences True)
  _ <- P.selectPersona store owner (authToken loggedIn) (personaId writer)
  captured <- newIORef ""
  let fixture context _ = writeIORef captured context >> pure "HTTP fixture: a possibility for contemplation."
      monkApp = API.monkRouter catalog store (Just fixture) (\_ respond -> respond (responseLBS status404 [] ""))
      callMonk method body = do
        chunks <- newIORef (LBS.toStrict (encode body))
        output <- newIORef (status500,LBS.empty)
        let request = defaultRequest {requestMethod=method,pathInfo=["monk"],requestHeaders=[("Authorization","Bearer "<>TE.encodeUtf8 (authToken loggedIn)),("Content-Type","application/json")],requestBody=atomicModifyIORef' chunks (\chunk -> (B.empty,chunk))}
        _ <- monkApp request $ \response -> do
          let (status,_,withBody)=responseToStream response
          bytes <- newIORef LBS.empty
          withBody $ \stream -> stream (\builder -> modifyIORef' bytes (<>toLazyByteString builder)) (pure ())
          content <- readIORef bytes
          writeIORef output (status,content)
          pure ResponseReceived
        readIORef output
      contextBody ident = object ["scene" .= TE.decodeUtf8 (LBS.toStrict (encode (object ["personaId" .= ident,"view" .= object ["tileId" .= (32::Int),"primary" .= (42::Int),"resulting" .= (21::Int)]]))),"question" .= ("What does this mean?" :: T.Text)]
  (sent,_) <- callMonk "POST" (contextBody (personaId writer))
  assert "explicit monk question succeeds over authenticated HTTP" (sent==status200)
  prompt <- readIORef captured
  assert "monk provider receives tile, chakra, bilingual texts and trigrams" (all (`T.isInfixOf` prompt) ["Anahata","Mahar-loka","textJudgmentChinese","textImageChinese","upperTrigram","nuclear"])
  assert "monk provider does not receive private diary prose" (not ("Private reflection" `T.isInfixOf` prompt))
  (fetched,body) <- callMonk "GET" Null
  assert "HTTP monk response persists and can be revisited" (fetched==status200 && "HTTP fixture:" `T.isInfixOf` T.pack (LBS.unpack body))
  writeIORef captured ""
  (stale,_) <- callMonk "POST" (contextBody (personaId writer+10000))
  notSent <- readIORef captured
  assert "stale persona question is rejected before model invocation" (stale==status409 && T.null notSent)
  withStore store $ \c -> do
    _ <- execute c "INSERT INTO monk_exchanges(persona_id,scene,question,answer) SELECT ?, '{}'::jsonb, 'Paging fixture', 'Earlier dialogue remains reachable' FROM generate_series(1,100)" (Only (personaId writer))
    pure ()
  newestPage <- P.monkExchanges store player
  let member key (Object fields) = maybe Null id (KM.lookup key fields)
      member _ _ = Null
      values v = case fromJSON (member "exchanges" v) :: Result [Value] of Success xs -> xs; _ -> []
      firstId = case values newestPage of
        x:_ -> case fromJSON (member "id" x) :: Result Int of Success ident -> Just ident; _ -> Nothing
        [] -> Nothing
  assert "monk history is bounded and exposes an earlier page" (length (values newestPage)==100 && member "hasMore" newestPage==Bool True)
  olderPage <- P.monkExchangesPage store player firstId
  assert "earlier monk conversations remain accessible without overlap" (not (null (values olderPage)) && all (`notElem` values newestPage) (values olderPage))
  _ <- setAccountPreferences store player beforeConsent
  loaded <- J.getJourney store domain player
  assert "book edits survive reload" (loaded == reflected)
  withStore store $ \c -> do
    saved <- query c "SELECT tile_note,cast_note_snapshot,journal FROM game_events WHERE id=?" (Only eventId) :: IO [(T.Text,T.Text,T.Text)]
    assert "editing preserves the cast note snapshot" (saved==[("Edited after casting","Before casting","A separate reflection")])
  sibling <- J.getJourney store domain ub
  forbidden <- try (J.commandJourney store domain ub (JourneyCommand (revision sibling) (userPersonaId ub) "entry-note" (Just "wrong persona") target)) :: IO (Either StoreError Value)
  assert "book entries cannot be edited across personas" (case forbidden of Left (Conflict _) -> True; _ -> False)
  retry <- try (send linesDone "result" Nothing Nothing) :: IO (Either StoreError Value)
  assert "retry cannot create a duplicate book entry" (case retry of Left (Conflict _) -> True; _ -> False)
  let diaryId = personaId writer
  _ <- P.selectPersona store owner (authToken loggedIn) diaryId
  deniedDelete <- try (P.deleteDiary store (User 999 "unrelated" Nothing) diaryId) :: IO (Either StoreError Int)
  assert "another player cannot remove the diary" (case deniedDelete of Left (NotFound _) -> True; _ -> False)
  _ <- P.deleteDiary store owner diaryId
  remaining <- P.listPersonas store owner
  assert "deleted diary is absent even from archived personas" (all ((/= diaryId) . personaId) remaining)
  session <- authenticate store (authToken loggedIn)
  assert "deletion clears selection without signing out" (userPersonaId session == Nothing)
  unchanged <- J.getJourney store domain ub
  assert "deletion preserves sibling diary" (unchanged == sibling)
  withStore store $ \c -> do
    [Only gone] <- query c "SELECT NOT EXISTS (SELECT FROM game_events WHERE id=?) AND NOT EXISTS (SELECT FROM game_sessions WHERE persona_id=?) AND NOT EXISTS (SELECT FROM persona_audit WHERE persona_id=?) AND NOT EXISTS (SELECT FROM journey_workflows WHERE persona_id=?) AND NOT EXISTS (SELECT FROM persona_questions WHERE persona_id=?)" (eventId,diaryId,diaryId,diaryId,diaryId)
    assert "diary content and history removed" gone
  -- Each case is a separate off-board journey; no board rules or seeds change.
  forM_ ["How can I listen today?", "  \n "] $ \annotation -> do
    person <- P.createPersona store owner draft
    let player = owner {userPersonaId=Just (personaId person)}
        expected = if T.null (T.strip annotation) then "What endures?" else T.strip annotation
    fresh <- J.getJourney store domain player
    enduringState <- J.commandJourney store domain player (JourneyCommand (revision fresh) (userPersonaId player) "personal-question" (Just "What endures?") Nothing)
    started <- J.commandJourney store domain player (JourneyCommand (revision enduringState) (userPersonaId player) "begin" (Just annotation) Nothing)
    assert "annotated casting resumes identically" . (== started) =<< J.getJourney store domain player
    completed <- foldM (\saved _ -> J.commandJourney store domain player (JourneyCommand (revision saved) (userPersonaId player) "line" Nothing Nothing)) started [1..6::Int]
    recorded <- J.commandJourney store domain player (JourneyCommand (revision completed) (userPersonaId player) "result" Nothing Nothing)
    [(ident,actual,PG.Aeson context)] <- withStore store $ \c -> query c "SELECT e.id,e.question,e.casting_question_context FROM game_events e JOIN game_sessions s ON s.id=e.game_session_id WHERE s.persona_id=?" (Only (personaId person)) :: IO [(Int,T.Text,PG.Aeson Value)]
    assert "actual casting question and separate enduring snapshot persist" (actual == expected && context == object ["annotation" .= T.strip annotation,"enduringQuestion" .= ("What endures?"::T.Text)])
    [Only original] <- withStore store $ \c -> query c "SELECT personal_question FROM persona_diaries WHERE persona_id=?" (Only (personaId person)) :: IO [Only T.Text]
    assert "annotation never overwrites enduring question" (original == "What endures?")
    interpretationContext <- contemplationContext store domain player ident
    assert "AI gets selected question and enduring context" (contemplationQuestion interpretationContext == expected && maybe False (T.isInfixOf "What endures?") (contemplationPersonaContext interpretationContext))
    assert "opening saved result creates no repeated casting or event" . (== recorded) =<< J.getJourney store domain player
  beforeLegacy <- P.listPersonas store owner
  withStore store $ \c -> do
    _ <- execute_ c "ALTER TABLE journey_workflows ADD COLUMN user_id INTEGER"
    pure ()
  refused <- try (migrate store) :: IO (Either SomeException ())
  assert "obsolete schema refuses destructive automatic reset" (case refused of Left _ -> True; _ -> False)
  afterLegacy <- P.listPersonas store owner
  assert "obsolete schema refusal preserves personas" (beforeLegacy==afterLegacy)
  previewResetAcceptance store
  putStrLn "PostgreSQL persona acceptance passed"

assert :: String -> Bool -> IO ()
assert label ok = unless ok (fail label) >> putStrLn ("ok - " ++ label)

revision :: Value -> Int
revision (Object document) = case KM.lookup "workflow" document of
  Just value -> case fromJSON value of Success workflow -> workflowRevision workflow; _ -> error "Invalid workflow fixture"
  _ -> error "Missing workflow fixture"
revision _ = error "Missing journey fixture"

historyLanding :: Value -> Maybe Int
historyLanding = parseMaybe (withObject "projection" (\obj -> do
  entries <- obj .: "history"
  case entries of
    latest:_ -> withObject "event" (.: "landing") latest
    _ -> fail "No history"))

-- This fixture is isolated in this suite's temporary schema. Never reset a
-- differently named database, even when explicitly supplied for ordinary tests.
previewResetAcceptance :: Store -> IO ()
previewResetAcceptance store = do
  database <- withStore store (\c -> query_ c "SELECT current_database()" :: IO [Only T.Text])
  if database /= [Only "leela_preview"] then do
    refused <- try (resetPreviewActivities store "test-release") :: IO (Either StoreError PreviewResetResult)
    assert "reset refuses a database other than leela_preview" (case refused of Left (InvalidInput _) -> True; _ -> False)
  else do
    let credentials = AuthRequest "reset_preview_player" "preview-reset-password" (Just "reset@example.invalid") (Just True)
        draft = PersonaDraft "Before reset" "A preview journey" [] "" Nothing Nothing
        snapshot = withStore store (\c -> query_ c "SELECT jsonb_build_object('users',(SELECT jsonb_agg(to_jsonb(u) ORDER BY id) FROM users u),'preferences',(SELECT jsonb_agg(to_jsonb(p) ORDER BY user_id) FROM account_preferences p),'referenceStates',(SELECT count(*) FROM reference_leela),'referenceHexagrams',(SELECT count(*) FROM reference_hexagrams),'administrators',(SELECT count(*) FROM admin_account))" :: IO [Only (PG.Aeson Value)])
    registered <- register store credentials
    _ <- P.createPersona store (authUser registered) draft
    session <- login store credentials
    before <- snapshot
    rejected <- try (resetPreviewActivities store " ") :: IO (Either StoreError PreviewResetResult)
    assert "blank reset key refuses without clearing activity" (case rejected of Left (InvalidInput _) -> True; _ -> False)
    outcome <- resetPreviewActivities store "preview-fresh-start-test"
    assert "explicit preview reset applies once" (case outcome of Applied accounts people -> accounts > 0 && people > 0; _ -> False)
    after <- snapshot
    assert "reset preserves registrations, hashes, email, preferences, references and administrators" (before == after)
    withStore store $ \c -> do
      [Only empty] <- query_ c "SELECT NOT EXISTS(SELECT FROM personas) AND NOT EXISTS(SELECT FROM game_sessions) AND NOT EXISTS(SELECT FROM game_events) AND NOT EXISTS(SELECT FROM contemplations) AND NOT EXISTS(SELECT FROM questions) AND NOT EXISTS(SELECT FROM persona_questions) AND NOT EXISTS(SELECT FROM persona_audit) AND NOT EXISTS(SELECT FROM journey_workflows) AND NOT EXISTS(SELECT FROM diary_entries) AND NOT EXISTS(SELECT FROM vortex_travels) AND NOT EXISTS(SELECT FROM monk_exchanges) AND NOT EXISTS(SELECT FROM llm_requests) AND NOT EXISTS(SELECT FROM usage_events) AND NOT EXISTS(SELECT FROM player_activity) AND NOT EXISTS(SELECT FROM auth_sessions WHERE persona_id IS NOT NULL)" :: IO [Only Bool]
      assert "preview reset clears all journeys, diaries, castings, selections and activity" empty
    keptSession <- authenticate store (authToken session)
    assert "existing session remains authenticated with no selected persona" (userId keptSession == userId (authUser registered) && userPersonaId keptSession == Nothing)
    relogged <- login store credentials
    assert "original password logs into the same account after reset" (userId (authUser relogged) == userId keptSession)
    fresh <- P.createPersona store keptSession draft
    repeated <- resetPreviewActivities store "preview-fresh-start-test"
    remaining <- P.listPersonas store keptSession
    assert "restart with the same release key preserves new activity" (repeated == AlreadyApplied && map personaId remaining == [personaId fresh])
