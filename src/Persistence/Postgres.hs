{-# LANGUAGE OverloadedStrings #-}

module Persistence.Postgres
  ( Store
  , guardPersona
  , selectedPersonaId
  , withStore
  , loadGameView
  , resolveState
  , StoreError (..)
  , getAccountPreferences
  , setAccountPreferences
  , withReadingConsent
  , readingAIAllowed
  , authenticate
  , completeCasting
  , contemplateEvent
  , contemplationCosts
  , contemplationContext
  , createQuestion
  , deleteQuestion
  , getGameView
  , login
  , migrate
  , PreviewResetResult (..)
  , resetPreviewActivities
  , newCasting
  , newStore
  , nextCasting
  , register
  , saveJournal
  , updateQuestion
  )
where

import Domain.Koan (centralKoan)
import Control.Exception (Exception, bracket, bracket_, throwIO, try)
import Control.Monad (unless)
import Data.Int (Int64)
import Data.Aeson (Value, encode)
import qualified Data.ByteString.Lazy as LBS
import Crypto.BCrypt (hashPasswordUsingPolicy, slowerBcryptHashingPolicy, validatePassword)
import Crypto.Random (getRandomBytes)
import qualified Data.ByteString as BS
import Data.Char (isAlphaNum, isSpace, isControl)
import Data.Maybe (listToMaybe)
import Data.Text (Text)
import qualified Data.Text as T
import qualified Data.Text.Encoding as TE
import Database.PostgreSQL.Simple
import Database.PostgreSQL.Simple.FromRow (FromRow (..), field)
import qualified Database.PostgreSQL.Simple.Newtypes as PG
import Domain.Persona (Persona, personaPrompt)
import Domain.Game
import qualified Persistence.Reference as Reference
import qualified Persistence.PersonaSchema as PersonaSchema
import qualified Persistence.Analytics as Analytics
import Domain.Contemplation
import Domain.Types (DomainData (..), LeelaState (..))
import Runtime.Casting (freshCastingState)
import Engine.Casting (CastingResult (..), CastingState, nextCastingState, result)
import Engine.Game (accessibleStateIds, castingLanding, castingTransition, transitionAt)
import Domain.Journey (Workflow (..), initialWorkflow)
import Interpretation.ContemplationModel (ContemplationModel (..), ModelError (..))
import Numeric (showHex)
import Data.Word (Word8)

newtype Store = Store BS.ByteString

data StoreError
  = InvalidCredentials
  | InvalidSession
  | UsernameTaken
  | RateLimited
  | InvalidInput Text
  | NotFound Text
  | Conflict Text
  | CorruptData Text
  | ExternalService Text
  deriving (Eq, Show)

instance Exception StoreError

newStore :: BS.ByteString -> Store
newStore = Store

withStore :: Store -> (Connection -> IO a) -> IO a
withStore (Store connectionString) =
  bracket (connectPostgreSQL connectionString) close

migrate :: Store -> IO ()
migrate store = withStore store $ \connection -> withTransaction connection $ do
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash BYTEA NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  _ <- execute_ connection "ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS account_preferences (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, reading_ai_consent BOOLEAN NOT NULL DEFAULT FALSE, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS auth_attempts (username TEXT PRIMARY KEY, attempts INTEGER NOT NULL, started_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  -- Refuse obsolete account-owned schemas rather than deleting saved histories.
  _ <- execute_ connection "DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='journey_workflows' AND column_name='user_id') THEN RAISE EXCEPTION 'Legacy account-owned schema requires an explicit preservation migration'; END IF; END $$"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS personas (id SERIAL PRIMARY KEY, player_id INTEGER NOT NULL REFERENCES users(id), document JSONB NOT NULL, archived BOOLEAN NOT NULL DEFAULT FALSE, UNIQUE(id, player_id))"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS auth_sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, persona_id INTEGER, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), FOREIGN KEY(persona_id,user_id) REFERENCES personas(id,player_id))"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS game_sessions (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, persona_id INTEGER NOT NULL UNIQUE, current_state_id INTEGER NOT NULL DEFAULT 1 CHECK (current_state_id BETWEEN 1 AND 72), previous_state_id INTEGER, casting JSONB, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), FOREIGN KEY(persona_id,user_id) REFERENCES personas(id,player_id))"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS questions (id SERIAL PRIMARY KEY, game_session_id INTEGER NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE, state_id INTEGER NOT NULL, body TEXT NOT NULL, ai_proposed_text TEXT, finalized_at TIMESTAMPTZ, UNIQUE(game_session_id, state_id))"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS game_events (id SERIAL PRIMARY KEY, game_session_id INTEGER NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE, from_state_id INTEGER NOT NULL, to_state_id INTEGER NOT NULL, question TEXT NOT NULL, journal TEXT NOT NULL DEFAULT '', casting_result JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS contemplations (game_event_id INTEGER PRIMARY KEY REFERENCES game_events(id) ON DELETE CASCADE, response JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS llm_requests (id SERIAL PRIMARY KEY, game_event_id INTEGER REFERENCES game_events(id) ON DELETE SET NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, requested_at TIMESTAMPTZ NOT NULL DEFAULT now(), provider TEXT NOT NULL, model TEXT NOT NULL, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, cached_input_tokens INTEGER NOT NULL DEFAULT 0, latency_ms INTEGER NOT NULL DEFAULT 0, estimated_cost_micros INTEGER NOT NULL DEFAULT 0, succeeded BOOLEAN NOT NULL, error_message TEXT)"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS journey_workflows (persona_id INTEGER PRIMARY KEY REFERENCES personas(id) ON DELETE CASCADE, document JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  _ <- execute_ connection "ALTER TABLE game_events ADD COLUMN IF NOT EXISTS raw_casting JSONB"
  _ <- execute_ connection "ALTER TABLE game_events ADD COLUMN IF NOT EXISTS previous_state_id INTEGER"
  _ <- execute_ connection "ALTER TABLE game_events ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ"
  _ <- execute_ connection "ALTER TABLE journey_workflows ADD COLUMN IF NOT EXISTS tile_note TEXT NOT NULL DEFAULT ''"
  _ <- execute_ connection "ALTER TABLE journey_workflows ADD COLUMN IF NOT EXISTS cast_note_snapshot TEXT NOT NULL DEFAULT ''"
  _ <- execute_ connection "ALTER TABLE game_events ADD COLUMN IF NOT EXISTS tile_note TEXT NOT NULL DEFAULT ''"
  _ <- execute_ connection "ALTER TABLE game_events ADD COLUMN IF NOT EXISTS cast_note_snapshot TEXT NOT NULL DEFAULT ''"
  _ <- execute_ connection "ALTER TABLE journey_workflows ADD COLUMN IF NOT EXISTS casting_question_context JSONB"
  _ <- execute_ connection "ALTER TABLE game_events ADD COLUMN IF NOT EXISTS casting_question_context JSONB"
  _ <- execute_ connection "ALTER TABLE game_sessions DROP CONSTRAINT IF EXISTS game_sessions_current_state_id_check"
  _ <- execute_ connection "ALTER TABLE game_sessions ADD CONSTRAINT game_sessions_current_state_id_check CHECK (current_state_id BETWEEN 0 AND 72)"
  _ <- execute_ connection "ALTER TABLE game_sessions ALTER COLUMN current_state_id SET DEFAULT 0"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS persona_diaries (persona_id INTEGER PRIMARY KEY REFERENCES personas(id) ON DELETE CASCADE, personal_question TEXT NOT NULL DEFAULT '', bookmark JSONB NOT NULL DEFAULT '{}'::jsonb)"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS diary_entries (id BIGSERIAL PRIMARY KEY, persona_id INTEGER NOT NULL REFERENCES personas(id) ON DELETE CASCADE, event_id INTEGER REFERENCES game_events(id) ON DELETE CASCADE, position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 72), question TEXT NOT NULL DEFAULT '', reflection TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS monk_exchanges (id BIGSERIAL PRIMARY KEY, persona_id INTEGER NOT NULL REFERENCES personas(id) ON DELETE CASCADE, scene JSONB NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  -- Retain the earliest meaningful legacy diary question; never import the universal koan.
  _ <- execute_ connection "INSERT INTO persona_diaries(persona_id,personal_question) SELECT DISTINCT ON (persona_id) persona_id,question FROM diary_entries WHERE btrim(question)<>'' AND question NOT LIKE '%before I become%' ORDER BY persona_id,created_at,id ON CONFLICT(persona_id) DO NOTHING"

  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS vortex_travels (id BIGSERIAL PRIMARY KEY, persona_id INTEGER NOT NULL REFERENCES personas(id) ON DELETE CASCADE, game_event_id INTEGER UNIQUE REFERENCES game_events(id) ON DELETE CASCADE, from_state_id INTEGER NOT NULL CHECK(from_state_id BETWEEN 1 AND 72), to_state_id INTEGER NOT NULL CHECK(to_state_id BETWEEN 1 AND 72), created_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  PersonaSchema.migratePersonas connection
  Analytics.migrateAnalytics connection
  Reference.migrateReferences connection
  _ <- execute_ connection "ALTER TABLE contemplations ADD COLUMN IF NOT EXISTS source_context JSONB"
  pure ()

register :: Store -> AuthRequest -> IO AuthResponse
register store request = do
  validateAuth request
  throttleAuth store request
  hashed <- hashPasswordUsingPolicy slowerBcryptHashingPolicy (TE.encodeUtf8 (authPassword request))
  passwordHash <- maybe (throwIO (CorruptData "Could not hash password")) pure hashed
  withStore store $ \connection -> withTransaction connection $ do
    inserted <- query connection "INSERT INTO users (username, password_hash, email) VALUES (?, ?, ?) ON CONFLICT (username) DO NOTHING RETURNING id" (normalizedUsername request, passwordHash, authEmail request) :: IO [Only Int]
    case inserted of
      [Only newUserId] -> do
        _ <- execute connection "INSERT INTO account_preferences(user_id,reading_ai_consent) VALUES (?,?)" (newUserId, authAIConsent request == Just True)
        issueToken connection (User newUserId (normalizedUsername request) Nothing)
      _ -> throwIO UsernameTaken

login :: Store -> AuthRequest -> IO AuthResponse
login store request = do
  throttleAuth store request
  withStore store $ \connection -> withTransaction connection $ loginOn connection
  where
   loginOn connection = do
    matches <- query connection "SELECT id, username, password_hash FROM users WHERE username = ?" (Only (normalizedUsername request)) :: IO [(Int, Text, BS.ByteString)]
    case matches of
      [(matchedId, matchedName, passwordHash)]
        | validatePassword passwordHash (TE.encodeUtf8 (authPassword request)) ->
            do
              _ <- execute connection "DELETE FROM auth_attempts WHERE username=?" (Only (normalizedUsername request))
              Analytics.recordEvent connection matchedId "login" Nothing
              issueToken connection (User matchedId matchedName Nothing)
      _ -> throwIO InvalidCredentials

-- No email or credentials are returned through the preferences endpoint.
getAccountPreferences :: Store -> User -> IO AccountPreferences
getAccountPreferences store user = withStore store $ \connection ->
  AccountPreferences <$> readingAIAllowed connection user

readingAIAllowed :: Connection -> User -> IO Bool
readingAIAllowed connection user = do
  rows <- query connection "SELECT reading_ai_consent FROM account_preferences WHERE user_id=?" (Only (userId user)) :: IO [Only Bool]
  pure (rows == [Only True])

setAccountPreferences :: Store -> User -> AccountPreferences -> IO AccountPreferences
setAccountPreferences store user preferences = withStore store $ \connection -> withTransaction connection $ do
  _ <- query connection "SELECT 1 FROM pg_advisory_xact_lock(1818584429, ?)" (Only (userId user)) :: IO [Only Int]
  _ <- execute connection "INSERT INTO account_preferences(user_id,reading_ai_consent) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET reading_ai_consent=EXCLUDED.reading_ai_consent,updated_at=now()" (userId user, readingAIConsent preferences)
  pure preferences

-- Consent changes wait for any in-flight private reading, then govern the next call.
withReadingConsent :: Store -> User -> IO a -> IO a
withReadingConsent store user action = withStore store $ \connection -> bracket_
  (query connection "SELECT 1 FROM pg_advisory_lock(1818584429, ?)" (Only (userId user)) :: IO [Only Int])
  (query connection "SELECT pg_advisory_unlock(1818584429, ?)" (Only (userId user)) :: IO [Only Bool]) $ do
    allowed <- readingAIAllowed connection user
    if allowed then action else throwIO (Conflict "AI readings are off. Enable them in Account settings to request a reading.")

throttleAuth :: Store -> AuthRequest -> IO ()
throttleAuth store request = withStore store $ \connection -> do
  rows <- query connection "INSERT INTO auth_attempts(username,attempts) VALUES (?,1) ON CONFLICT(username) DO UPDATE SET attempts=CASE WHEN auth_attempts.started_at < now()-interval '15 minutes' THEN 1 ELSE auth_attempts.attempts+1 END, started_at=CASE WHEN auth_attempts.started_at < now()-interval '15 minutes' THEN now() ELSE auth_attempts.started_at END RETURNING attempts" (Only (normalizedUsername request)) :: IO [Only Int]
  case rows of
    [Only attempts] | attempts <= 10 -> pure ()
    _ -> throwIO RateLimited

authenticate :: Store -> Text -> IO User
authenticate store rawToken = withStore store $ \connection -> do
  rows <- query connection "SELECT users.id, users.username, CASE WHEN personas.archived=FALSE THEN auth_sessions.persona_id ELSE NULL END FROM auth_sessions LEFT JOIN personas ON personas.id=auth_sessions.persona_id JOIN users ON users.id = auth_sessions.user_id WHERE token = ?" (Only (stripBearer rawToken))
  maybe (throwIO InvalidSession) (pure . userFromRow) (listToMaybe rows)

getGameView :: Store -> DomainData -> User -> IO GameView
getGameView store domain user = withStore store $ \connection -> loadGameView connection domain user

createQuestion :: Store -> DomainData -> User -> QuestionRequest -> IO GameView
createQuestion store domain user request = do
  body <- validateText "Question" (requestedQuestionText request)
  withStore store $ \connection -> withTransaction connection $ do
    guardWorkflow connection user
    journey <- loadJourney connection user
    inserted <- query connection "INSERT INTO questions (game_session_id, state_id, body) VALUES (?, ?, ?) ON CONFLICT (game_session_id, state_id) DO NOTHING RETURNING id" (journeySessionId journey, journeyCurrentStateId journey, body) :: IO [Only Int]
    if null inserted then throwIO (Conflict "A question already exists for this encounter") else loadGameView connection domain user

updateQuestion :: Store -> DomainData -> User -> Int -> QuestionRequest -> IO GameView
updateQuestion store domain user requestedId request = do
  body <- validateText "Question" (requestedQuestionText request)
  withStore store $ \connection -> withTransaction connection $ do
    guardWorkflow connection user
    changed <- execute connection "UPDATE questions SET body = ? FROM game_sessions WHERE questions.id = ? AND questions.game_session_id = game_sessions.id AND game_sessions.persona_id = ? AND questions.state_id = game_sessions.current_state_id" (body, requestedId, selectedPersonaId user)
    if changed == 0 then throwIO (NotFound "Question") else loadGameView connection domain user

deleteQuestion :: Store -> DomainData -> User -> Int -> IO GameView
deleteQuestion store domain user requestedId = withStore store $ \connection -> withTransaction connection $ do
  guardWorkflow connection user
  changed <- execute connection "DELETE FROM questions USING game_sessions WHERE questions.id = ? AND questions.game_session_id = game_sessions.id AND game_sessions.persona_id = ? AND questions.state_id = game_sessions.current_state_id" (requestedId, selectedPersonaId user)
  if changed == 0 then throwIO (NotFound "Question") else loadGameView connection domain user

newCasting :: Store -> DomainData -> User -> IO GameView
newCasting store domain user = withStore store $ \connection -> withTransaction connection $ do
  guardWorkflow connection user
  journey <- loadJourney connection user
  if transitionAt (journeyCurrentStateId journey) /= Nothing then throwIO (Conflict "Follow the vortex in /journey/ before casting") else pure ()
  casting <- freshCastingState
  changed <- execute connection "UPDATE game_sessions SET casting = ?, updated_at = now() WHERE persona_id = ?" (PG.Aeson casting, selectedPersonaId user)
  if changed == 0 then throwIO (NotFound "Game session") else loadGameView connection domain user

nextCasting :: Store -> DomainData -> User -> IO GameView
nextCasting store domain user = withStore store $ \connection -> withTransaction connection $ do
  guardWorkflow connection user
  journey <- loadJourney connection user
  if transitionAt (journeyCurrentStateId journey) /= Nothing then throwIO (Conflict "Follow the vortex in /journey/ before casting") else pure ()
  activeQuestion <- loadQuestion connection journey
  case activeQuestion of
    Nothing -> throwIO (Conflict "Create a question before beginning the casting")
    Just question -> do
      currentCasting <- loadCasting connection journey
      let advanced = nextCastingState currentCasting
      _ <- execute connection "UPDATE game_sessions SET casting = ?, updated_at = now() WHERE id = ?" (PG.Aeson advanced, journeySessionId journey)
      case result advanced of
        Just castingResult | result currentCasting == Nothing -> completeCasting connection journey question advanced castingResult
        _ -> pure ()
      loadGameView connection domain user

completeCasting :: Connection -> JourneyState -> Question -> CastingState -> CastingResult -> IO ()
completeCasting connection journey question castingState castingResult = do
  _ <- execute connection "UPDATE questions SET finalized_at=now() WHERE id=?" (Only (questionId question))
  let destination = castingLanding (journeyCurrentStateId journey) castingResult
  eventRows <- query connection "INSERT INTO game_events (game_session_id, from_state_id, to_state_id, question, casting_result, acknowledged_at) VALUES (?, ?, ?, ?, ?, now()) RETURNING id" (journeySessionId journey, journeyCurrentStateId journey, destination, questionText question, PG.Aeson castingResult) :: IO [Only Int]
  owners <- query connection "SELECT user_id FROM game_sessions WHERE id=?" (Only (journeySessionId journey)) :: IO [Only Int]
  case (eventRows,owners) of
    ([Only eventId],[Only uid]) -> do
      Analytics.recordEvent connection uid "cast" (Just eventId)
      Analytics.recordEvent connection uid "move" (Just eventId)
    _ -> throwIO (CorruptData "Could not record casting activity")
  _ <- execute connection "UPDATE game_sessions SET previous_state_id = current_state_id, current_state_id = ?, casting = ?, updated_at = now() WHERE id = ?" (destination, PG.Aeson castingState, journeySessionId journey)
  case (castingTransition (journeyCurrentStateId journey) castingResult,eventRows) of
    (Just _,[Only eventId]) -> do
      let pending=(initialWorkflow destination (Just (journeyCurrentStateId journey))) {workflowStage="vortex",workflowCasting=Just castingState,workflowEventId=Just eventId}
      _ <- execute connection "INSERT INTO journey_workflows(persona_id,document) VALUES (?,?) ON CONFLICT(persona_id) DO UPDATE SET document=jsonb_set(EXCLUDED.document,'{workflowRevision}',to_jsonb(COALESCE((journey_workflows.document->>'workflowRevision')::integer,0)+1)),updated_at=now()" (journeyPersonaId journey,PG.Aeson pending)
      pure ()
    _ -> pure ()

saveJournal :: Store -> DomainData -> User -> Int -> JournalRequest -> IO GameView
saveJournal store domain user eventId request = withStore store $ \connection -> withTransaction connection $ do
  guardWorkflow connection user
  changed <- execute connection "UPDATE game_events SET journal = ? FROM game_sessions WHERE game_events.id = ? AND game_events.game_session_id = game_sessions.id AND game_sessions.persona_id = ?" (T.strip (journalText request), eventId, selectedPersonaId user)
  if changed == 0 then throwIO (NotFound "Game event") else loadGameView connection domain user

contemplateEvent :: Store -> DomainData -> ContemplationModel -> User -> Int -> IO ContemplationView
contemplateEvent store domain model user requestedEventId = do
  context <- contemplationContext store domain user requestedEventId
  -- Ownership is checked before locking. A session advisory lock serializes
  -- provider calls for this event across tabs and service instances; a retry
  -- arriving during generation waits, then consumes the persisted response.
  withStore store $ \connection -> bracket_
    (query connection "SELECT 1 FROM pg_advisory_lock(1818584429, ?)" (Only (userId user)) :: IO [Only Int])
    (query connection "SELECT pg_advisory_unlock(1818584429, ?)" (Only (userId user)) :: IO [Only Bool]) $ bracket_
    (query connection "SELECT 1 FROM pg_advisory_lock(1818584428, ?)" (Only requestedEventId) :: IO [Only Int])
    (query connection "SELECT pg_advisory_unlock(1818584428, ?)" (Only requestedEventId) :: IO [Only Bool]) $ do
      cached <- query connection "SELECT response,source_context FROM contemplations WHERE game_event_id = ?" (Only requestedEventId) :: IO [(PG.Aeson ContemplationResponse, Maybe (PG.Aeson ContemplationContext))]
      case cached of
        [(PG.Aeson response, savedContext)] -> pure (ContemplationView requestedEventId (maybe context (\(PG.Aeson value) -> value) savedContext) response)
        _ -> generateContemplation store domain model user requestedEventId

generateContemplation :: Store -> DomainData -> ContemplationModel -> User -> Int -> IO ContemplationView
generateContemplation store domain model user requestedEventId = do
  context <- contemplationContext store domain user requestedEventId
  permitted <- withStore store $ \connection -> readingAIAllowed connection user
  if permitted then pure () else throwIO (Conflict "AI readings are off. Read the source text or enable AI in account settings.")
  outcome <- try (contemplate model context) :: IO (Either ModelError ModelResult)
  case outcome of
    Left modelError -> do
      withStore store $ \connection -> do
        _ <- execute connection "INSERT INTO llm_requests (game_event_id, user_id, provider, model, succeeded, error_message) VALUES (?, ?, 'openai', 'unavailable', FALSE, ?)" (requestedEventId, userId user, renderModelError modelError)
        pure ()
      throwIO (ExternalService (renderModelError modelError))
    Right modelResult -> withStore store $ \connection -> withTransaction connection $ do
      _ <- execute connection "INSERT INTO contemplations (game_event_id, response, source_context) VALUES (?, ?, ?) ON CONFLICT (game_event_id) DO UPDATE SET response = EXCLUDED.response, source_context = EXCLUDED.source_context, created_at = now()" (requestedEventId, PG.Aeson (modelContemplation modelResult), PG.Aeson context)
      _ <- execute connection "INSERT INTO llm_requests (game_event_id, user_id, provider, model, input_tokens, output_tokens, cached_input_tokens, latency_ms, estimated_cost_micros, succeeded) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)" (requestedEventId, userId user, modelProvider modelResult, modelName modelResult, modelInputTokens modelResult, modelOutputTokens modelResult, modelCachedInputTokens modelResult, modelLatencyMilliseconds modelResult, modelEstimatedCostMicros modelResult)
      pure (ContemplationView requestedEventId context (modelContemplation modelResult))

contemplationContext :: Store -> DomainData -> User -> Int -> IO ContemplationContext
contemplationContext store domain user requestedEventId = do
  (event, fromState) <- withStore store $ \connection -> do
    rows <- query connection "SELECT game_events.id, from_state_id, to_state_id, question, journal, casting_result FROM game_events JOIN game_sessions ON game_sessions.id = game_events.game_session_id WHERE game_events.id = ? AND game_sessions.persona_id = ?" (requestedEventId, selectedPersonaId user)
    case rows of
      [row] -> let found = eventFromRow row in pure (found, resolveState domain (gameEventFromStateId found))
      _ -> throwIO (NotFound "Game event")
  previous <- withStore store $ \connection -> query connection "SELECT previous_state_id FROM game_events WHERE id = ?" (Only requestedEventId) :: IO [Only (Maybe Int)]
  let casting = gameEventCastingResult event
  (version, referencedState, hexes, background) <- withStore store $ \connection ->
    Reference.loadCastingReferences connection (stateId fromState) (primaryBinaryValue casting) (transformedBinaryValue casting)
  context <- either (throwIO . CorruptData) pure (buildContemplationContextWith (`lookup` hexes) referencedState (gameEventQuestion event) casting)
  personaRows <- withStore store $ \connection -> query connection "SELECT document FROM personas WHERE id=? AND player_id=?" (selectedPersonaId user, userId user) :: IO [Only (PG.Aeson Persona)]
  persona <- case personaRows of
    [Only (PG.Aeson value)] -> pure value
    _ -> throwIO (NotFound "Persona context for interpretation")
  questionRows <- withStore store $ \connection -> query connection "SELECT casting_question_context FROM game_events WHERE id=?" (Only requestedEventId) :: IO [Only (Maybe (PG.Aeson Value))]
  let questionContext = case questionRows of
        [Only (Just (PG.Aeson value))] -> "\nCasting question context: " <> TE.decodeUtf8 (LBS.toStrict (encode value))
        _ -> ""
  pure context {contemplationBackgroundSources = Just background, contemplationCorpusVersion = Just version
    , contemplationPersonaContext = Just (personaPrompt persona <> "\nCentral koan: " <> centralKoan <> questionContext)
    , contemplationPreviousLeelaState = case previous of [Only value] -> resolveState domain <$> value; _ -> Nothing}

contemplationCosts :: Store -> User -> IO CostSummary
contemplationCosts store user = withStore store $ \connection -> do
  rows <- query connection "SELECT COUNT(*), COALESCE(AVG(estimated_cost_micros), 0)::bigint, COALESCE(SUM(estimated_cost_micros), 0)::bigint, COALESCE(AVG(input_tokens + output_tokens), 0)::bigint FROM llm_requests WHERE user_id = ? AND succeeded = TRUE AND requested_at >= date_trunc('month', now())" (Only (userId user)) :: IO [(Int, Int, Int, Int)]
  case rows of
    [(count, averageCost, totalCost, averageTokens)] -> pure (CostSummary count averageCost totalCost averageTokens)
    _ -> pure (CostSummary 0 0 0 0)

loadGameView :: Connection -> DomainData -> User -> IO GameView
loadGameView connection domain user = do
  journey <- loadJourney connection user
  activeQuestion <- loadQuestion connection journey
  activeCasting <- loadCastingMaybe connection journey
  eventRows <- query connection "SELECT id, from_state_id, to_state_id, question, journal, casting_result FROM game_events WHERE game_session_id = ? ORDER BY id DESC LIMIT 20" (Only (journeySessionId journey))
  pure GameView
    { gameUser = user
    , gameJourney = journey
    , gameCurrentState = resolveState domain (journeyCurrentStateId journey)
    , gameAccessibleStates = resolveState domain <$> accessibleStateIds (journeyCurrentStateId journey)
    , gameQuestion = activeQuestion
    , gameCasting = activeCasting
    , gameHistory = eventFromRow <$> eventRows
    }

loadJourney :: Connection -> User -> IO JourneyState
loadJourney connection user = do
  case userPersonaId user of Nothing -> throwIO (Conflict "Select a Persona before entering the Leela Field"); Just _ -> pure ()
  rows <- query connection "SELECT id, persona_id, current_state_id, previous_state_id FROM game_sessions WHERE persona_id = ?" (Only (selectedPersonaId user))
  maybe (throwIO (NotFound "Game session")) (pure . journeyFromRow) (listToMaybe rows)

loadQuestion :: Connection -> JourneyState -> IO (Maybe Question)
loadQuestion connection journey = do
  rows <- query connection "SELECT id, game_session_id, state_id, body, ai_proposed_text, finalized_at::text FROM questions WHERE game_session_id = ? AND state_id = ?" (journeySessionId journey, journeyCurrentStateId journey)
  pure (questionFromRow <$> listToMaybe rows)

loadCastingMaybe :: Connection -> JourneyState -> IO (Maybe CastingState)
loadCastingMaybe connection journey = do
  rows <- query connection "SELECT casting FROM game_sessions WHERE id = ? AND casting IS NOT NULL" (Only (journeySessionId journey)) :: IO [Only (PG.Aeson CastingState)]
  case rows of
    [] -> pure Nothing
    [Only (PG.Aeson casting)] -> pure (Just casting)
    _ -> throwIO (CorruptData "Multiple game sessions found")

loadCasting :: Connection -> JourneyState -> IO CastingState
loadCasting connection journey = loadCastingMaybe connection journey >>= maybe freshCastingState pure

resolveState :: DomainData -> Int -> LeelaState
resolveState _ 0 = LeelaState 0 "Before the board" centralKoan "Awaiting the first casting"
resolveState domain requestedId =
  case filter ((== requestedId) . stateId) (leelaStates domain) of
    state : _ -> state
    [] -> LeelaState requestedId ("Leela State " <> T.pack (show requestedId)) "Consciousness-state commentary is not yet seeded for this prototype." "Unseeded state"

issueToken :: Connection -> User -> IO AuthResponse
issueToken connection user = do
  randomBytes <- getRandomBytes 32
  let token = T.pack (concatMap byteHex (BS.unpack randomBytes))
  _ <- execute connection "INSERT INTO auth_sessions (token, user_id, persona_id) VALUES (?, ?, (SELECT min(id) FROM personas WHERE player_id=? AND archived=FALSE GROUP BY player_id HAVING COUNT(*)=1))" (token, userId user, userId user)
  pure (AuthResponse token user)

validateAuth :: AuthRequest -> IO ()
validateAuth request = do
  let name = normalizedUsername request
      password = authPassword request
  if T.length name < 3 || T.length name > 40 || T.any (not . validNameCharacter) name
    then throwIO (InvalidInput "Username must be 3-40 letters, numbers, underscores, or hyphens")
    else pure ()
  case authEmail request of
    Just email | T.length email > 254 || T.any (\c -> isSpace c || isControl c) email || length (T.splitOn "@" email) /= 2 || any T.null (T.splitOn "@" email) -> throwIO (InvalidInput "Enter a valid email address")
    _ -> pure ()
  if BS.length (TE.encodeUtf8 password) > 72 then throwIO (InvalidInput "Password must be at most 72 UTF-8 bytes") else pure ()
  if T.length password < 10
    then throwIO (InvalidInput "Password must contain at least 10 characters")
    else pure ()

validateText :: Text -> Text -> IO Text
validateText label value =
  let clean = T.strip value
   in if T.null clean then throwIO (InvalidInput (label <> " must not be empty")) else pure clean

normalizedUsername :: AuthRequest -> Text
normalizedUsername = T.toCaseFold . T.strip . authUsername

validNameCharacter :: Char -> Bool
validNameCharacter value = isAlphaNum value || value == '_' || value == '-'

stripBearer :: Text -> Text
stripBearer raw = maybe raw id (T.stripPrefix "Bearer " raw)

byteHex :: Word8 -> String
byteHex value = let encoded = showHex value "" in if length encoded == 1 then '0' : encoded else encoded

newtype UserRow = UserRow {userFromRow :: User}
instance FromRow UserRow where
  fromRow = UserRow <$> (User <$> field <*> field <*> field)

newtype JourneyRow = JourneyRow {journeyFromRow :: JourneyState}
instance FromRow JourneyRow where
  fromRow = JourneyRow <$> (JourneyState <$> field <*> field <*> field <*> field)

newtype QuestionRow = QuestionRow {questionFromRow :: Question}
instance FromRow QuestionRow where
  fromRow = QuestionRow <$> (Question <$> field <*> field <*> field <*> field <*> field <*> field)

newtype EventRow = EventRow {eventFromRow :: GameEvent}
instance FromRow EventRow where
  fromRow = EventRow <$> (GameEvent <$> field <*> field <*> field <*> field <*> field <*> (unwrapJson <$> field))
    where
      unwrapJson (PG.Aeson value) = value

-- All encounter mutations lock the session before consulting workflow ownership.
guardWorkflow :: Connection -> User -> IO ()
guardWorkflow connection user = do
  guardPersona connection user
  Analytics.recordActivity connection (userId user)
  _ <- query connection "SELECT id FROM game_sessions WHERE persona_id = ? FOR UPDATE" (Only (selectedPersonaId user)) :: IO [Only Int]
  active <- query connection "SELECT persona_id FROM journey_workflows WHERE persona_id = ? AND document->>'workflowStage' <> 'progress'" (Only (selectedPersonaId user)) :: IO [Only Int]
  if null active then pure () else throwIO (Conflict "Resume the active encounter in /journey/ before using prototype controls")

-- Captured at authentication, so switching another request cannot retarget this one.
selectedPersonaId :: User -> Maybe Int
selectedPersonaId = userPersonaId

-- Lock identity before journey writes so archiving cannot race a mutation.
guardPersona :: Connection -> User -> IO ()
guardPersona connection user = do
  rows <- query connection "SELECT id FROM personas WHERE id=? AND player_id=? AND archived=FALSE FOR UPDATE" (selectedPersonaId user,userId user) :: IO [Only Int]
  if null rows then throwIO (Conflict "Select an active Persona before entering the Leela Field") else pure ()

data PreviewResetResult = AlreadyApplied | Applied Int64 Int64
  deriving (Eq, Show)

-- Explicit, release-keyed maintenance for the isolated preview only. The receipt
-- and deletion commit together, so restarts cannot erase newly created journeys.
resetPreviewActivities :: Store -> Text -> IO PreviewResetResult
resetPreviewActivities store resetKey = withStore store $ \connection -> withTransaction connection $ do
  database <- query_ connection "SELECT current_database()" :: IO [Only Text]
  unless (database == [Only "leela_preview"] && not (T.null (T.strip resetKey))) $
    throwIO (InvalidInput "Activity reset requires leela_preview and a nonempty release key")
  _ <- query_ connection "SELECT 1 FROM pg_advisory_xact_lock(1818584429, 20261216)" :: IO [Only Int]
  _ <- execute_ connection "CREATE TABLE IF NOT EXISTS preview_activity_resets (reset_key TEXT PRIMARY KEY, completed_at TIMESTAMPTZ NOT NULL DEFAULT now(), accounts_kept BIGINT NOT NULL, personas_cleared BIGINT NOT NULL)"
  applied <- query connection "SELECT 1 FROM preview_activity_resets WHERE reset_key=?" (Only resetKey) :: IO [Only Int]
  if not (null applied) then pure AlreadyApplied else do
    -- Block concurrent registrations/persona creation until the reset commits.
    _ <- execute_ connection "LOCK TABLE users, personas, game_sessions IN ACCESS EXCLUSIVE MODE"
    [Only accounts] <- query_ connection "SELECT count(*) FROM users" :: IO [Only Int64]
    [Only personas] <- query_ connection "SELECT count(*) FROM personas" :: IO [Only Int64]
    _ <- execute_ connection "UPDATE auth_sessions SET persona_id=NULL WHERE persona_id IS NOT NULL"
    _ <- execute_ connection "DELETE FROM persona_questions"
    _ <- execute_ connection "DELETE FROM journey_workflows"
    _ <- execute_ connection "DELETE FROM game_sessions"
    _ <- execute_ connection "DELETE FROM persona_audit"
    _ <- execute_ connection "DELETE FROM personas"
    _ <- execute_ connection "DELETE FROM llm_requests"
    _ <- execute_ connection "DELETE FROM usage_events"
    _ <- execute_ connection "DELETE FROM player_activity"
    _ <- execute_ connection "UPDATE analytics_start SET started_at=now()"
    _ <- execute connection "INSERT INTO preview_activity_resets(reset_key,accounts_kept,personas_cleared) VALUES (?,?,?)" (resetKey,accounts,personas)
    pure (Applied accounts personas)
