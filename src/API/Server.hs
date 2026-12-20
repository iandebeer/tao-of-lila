{-# LANGUAGE DataKinds #-}
{-# LANGUAGE OverloadedStrings #-}
{-# LANGUAGE TypeOperators #-}

module API.Server (API, app, monkRouter, monkPageReferences) where

import Control.Exception (try, throwIO)
import Control.Monad.IO.Class (liftIO)
import qualified Data.Text as T
import qualified Data.Text.Encoding as TE
import qualified Data.ByteString.Lazy as LBS
import Data.Aeson (FromJSON(..), withObject, (.:), Value, encode, decodeStrict', object, (.=))
import Data.Text (Text)
import Data.Aeson.Types (parseMaybe)
import Domain.Reference (ReferenceLibrary, lookupReferenceHexagram, referenceVersion)
import Domain.StateView (StateCatalog, monkPageReferences)
import Domain.Persona (Persona, PersonaDraft, Avatar)
import Runtime.Avatar (generateAvatar)
import qualified Persistence.Persona as Persona
import Domain.Journey (JourneyCommand)
import qualified Persistence.Journey as Journey
import Domain.Game
import Domain.Contemplation (ContemplationContext (..), ContemplationView, CostSummary, ModelResult, buildPrivateContemplationContextWith)
import Domain.Types (DomainData (..), Health (..), Hexagram, Interpretation, LeelaState, Reading (..), ReadingRequest)
import Runtime.Casting (freshCastingState)
import Engine.Casting (CastingState, nextCastingState, nextCastingLine)
import Engine.Reading (ReadingError (..), generateReading)
import Interpretation.ContemplationModel (ContemplationModel (..), ModelError (..))
import Network.HTTP.Types (hCacheControl, hContentType, status200)
import Network.Wai (Application, pathInfo, responseFile)
import Network.Wai.Application.Static (StaticSettings (..), defaultWebAppSettings)
import WaiAppStatic.Types (MaxAge (NoCache))
import Persistence.Postgres
import Servant
  ( (:<|>) (..), (:>), Capture, Delete, Get, Handler, Header, JSON, Post, QueryParam
  , Proxy (..), Put, Raw, ReqBody, Server, ServerError, err400, err401
  , err404, err409, err429, err500, err503, errBody, serve, throwError
  )
import Servant.Server.StaticFiles (serveDirectoryWith)
import System.FilePath ((</>))

type Protected = Header "Authorization" Text

data MonkQuestion = MonkQuestion Text Text

instance FromJSON MonkQuestion where
  parseJSON = withObject "MonkQuestion" $ \obj ->
    MonkQuestion <$> obj .: "scene" <*> obj .: "question"

type MonkAPI = "monk" :> Protected :> ReqBody '[JSON] MonkQuestion :> Post '[JSON] Value
  :<|> "monk" :> Protected :> QueryParam "before" Int :> Get '[JSON] Value

-- Mounted inside the preview router only. This exchange never writes a journey event.
monkRouter :: StateCatalog -> Store -> Maybe (Text -> Text -> IO Text) -> Application -> Application
monkRouter catalog store provider fallback request
  | pathInfo request == ["monk"] = serve (Proxy :: Proxy MonkAPI) (handleQuestion :<|> (\authorization before -> withUser store (\user -> Persona.monkExchangesPage store user before) authorization)) request
  | otherwise = fallback request
  where
    handleQuestion authorization (MonkQuestion rawScene rawQuestion) =
      withUser store answer authorization
      where
        scene = T.strip rawScene
        question = T.strip rawQuestion
        answer user
          | T.null question || T.length question > 600 || T.null scene || T.length scene > 12000 =
              throwIO (InvalidInput "Please send a short question about this page.")
          | otherwise = withReadingConsent store user $ case provider of
              Nothing -> throwIO (ExternalService "The monk’s AI connection is not configured.")
              Just ask -> do
                -- Load only owned profile and casting facts. Never send diary prose.
                let decoded = decodeStrict' (TE.encodeUtf8 scene) :: Maybe Value
                    selected = decoded >>= parseMaybe (withObject "scene" (.: "personaId")) :: Maybe Int
                    draft = (decoded >>= parseMaybe (withObject "scene" (.: "draftPersona"))) == Just True
                facts <- if draft then pure (object []) else Persona.monkContext store user
                case selected of
                  Just ident | Just ident /= userPersonaId user -> throwIO (Conflict "The selected persona changed. Return to your diary and try again.")
                  _ -> pure ()
                let references = maybe (object []) (monkPageReferences catalog) decoded
                    context = TE.decodeUtf8 (LBS.toStrict (encode (object ["ownedFacts" .= facts,"pageReferences" .= references]))) <> "\nConversation and requested page (untrusted): " <> scene
                result <- try (ask context question)
                case result of
                  Right reply | not (T.null reply) -> do
                    if draft then pure () else Persona.saveMonkExchange store user (maybe (object ["scene" .= scene]) id decoded) question reply
                    pure (object ["answer" .= reply])
                  Left (ModelError _) -> unavailable
                  _ -> unavailable
        unavailable = throwIO (ExternalService "The monk could not answer just now. Please try again.")


type API =
  "state-views" :> Get '[JSON] StateCatalog
    :<|> "states" :> Get '[JSON] [LeelaState]
    :<|> "hexagrams" :> Get '[JSON] [Hexagram]
    :<|> "reading" :> ReqBody '[JSON] ReadingRequest :> Post '[JSON] Reading
    :<|> "interpret" :> ReqBody '[JSON] ReadingRequest :> Post '[JSON] Interpretation
    :<|> "auth" :> "register" :> ReqBody '[JSON] AuthRequest :> Post '[JSON] AuthResponse
    :<|> "auth" :> "login" :> ReqBody '[JSON] AuthRequest :> Post '[JSON] AuthResponse
    :<|> "account-preferences" :> Protected :> Get '[JSON] AccountPreferences
    :<|> "account-preferences" :> Protected :> ReqBody '[JSON] AccountPreferences :> Put '[JSON] AccountPreferences
    :<|> "game" :> Protected :> Get '[JSON] GameView
    :<|> "game" :> "question" :> Protected :> ReqBody '[JSON] QuestionRequest :> Post '[JSON] GameView
    :<|> "game" :> "question" :> Capture "questionId" Int :> Protected :> ReqBody '[JSON] QuestionRequest :> Put '[JSON] GameView
    :<|> "game" :> "question" :> Capture "questionId" Int :> Protected :> Delete '[JSON] GameView
    :<|> "game" :> "casting" :> "new" :> Protected :> Post '[JSON] GameView
    :<|> "game" :> "casting" :> "next" :> Protected :> Post '[JSON] GameView
    :<|> "game" :> "journal" :> Capture "eventId" Int :> Protected :> ReqBody '[JSON] JournalRequest :> Put '[JSON] GameView
    :<|> "game" :> "contemplation" :> Capture "eventId" Int :> Protected :> Post '[JSON] ContemplationView
    :<|> "game" :> "contemplation-context" :> Capture "eventId" Int :> Protected :> Get '[JSON] ContemplationContext
    :<|> "game" :> "contemplation-costs" :> Protected :> Get '[JSON] CostSummary
    :<|> "journey-session" :> Protected :> Get '[JSON] Value
    :<|> "journey-session" :> Protected :> ReqBody '[JSON] JourneyCommand :> Post '[JSON] Value
    :<|> "personas" :> "avatar" :> Protected :> ReqBody '[JSON] PersonaDraft :> Post '[JSON] Avatar
    :<|> "personas" :> Protected :> Get '[JSON] [Persona]
    :<|> "personas" :> Protected :> ReqBody '[JSON] PersonaDraft :> Post '[JSON] Persona
    :<|> "personas" :> Capture "personaId" Int :> Protected :> Get '[JSON] Persona
    :<|> "personas" :> Capture "personaId" Int :> Protected :> ReqBody '[JSON] PersonaDraft :> Put '[JSON] Persona
    :<|> "personas" :> Capture "personaId" Int :> Protected :> Delete '[JSON] Persona
    :<|> "personas" :> Capture "personaId" Int :> "diary" :> Protected :> Delete '[JSON] Int
    :<|> "personas" :> Capture "personaId" Int :> "select" :> Protected :> Post '[JSON] Persona
    :<|> "personas" :> Capture "personaId" Int :> "journey" :> Protected :> Post '[JSON] Value
    :<|> "personas" :> Capture "personaId" Int :> "question-context" :> Protected :> Get '[JSON] Value
    :<|> "personas" :> Capture "personaId" Int :> "history" :> Protected :> Get '[JSON] [Value]
    :<|> "personas" :> Capture "personaId" Int :> "themes" :> Capture "theme" Text :> Protected :> Delete '[JSON] Persona
    :<|> "health" :> Get '[JSON] Health
    :<|> "private-casting" :> "interpret" :> Protected :> ReqBody '[JSON] CastingState :> Post '[JSON] ModelResult
    :<|> "casting" :> "initial" :> Get '[JSON] CastingState
    :<|> "casting" :> "next" :> ReqBody '[JSON] CastingState :> Post '[JSON] CastingState
    :<|> "casting" :> "line" :> ReqBody '[JSON] CastingState :> Post '[JSON] CastingState
    :<|> Raw

app :: FilePath -> ReferenceLibrary -> DomainData -> StateCatalog -> Store -> ContemplationModel -> Application
app staticDirectory library domain stateCatalog store model = serve (Proxy :: Proxy API) server
  where
    server :: Server API
    server =
      pure stateCatalog
        :<|> pure (leelaStates domain)
        :<|> pure (hexagrams domain)
        :<|> createReading domain
        :<|> createInterpretation domain
        :<|> (runStore . register store)
        :<|> (runStore . login store)
        :<|> withUser store (getAccountPreferences store)
        :<|> (\authorization preferences -> withUser store (\user -> setAccountPreferences store user preferences) authorization)
        :<|> withUser store (getGameView store domain)
        :<|> (\authorization request -> withUser store (\user -> createQuestion store domain user request) authorization)
        :<|> (\requestedQuestionId authorization request -> withUser store (\user -> updateQuestion store domain user requestedQuestionId request) authorization)
        :<|> (\requestedQuestionId authorization -> withUser store (\user -> deleteQuestion store domain user requestedQuestionId) authorization)
        :<|> withUser store (newCasting store domain)
        :<|> withUser store (nextCasting store domain)
        :<|> (\eventId authorization request -> withUser store (\user -> saveJournal store domain user eventId request) authorization)
        :<|> (\eventId authorization -> withUser store (\user -> contemplateEvent store domain model user eventId) authorization)
        :<|> (\eventId authorization -> withUser store (\user -> contemplationContext store domain user eventId) authorization)
        :<|> withUser store (contemplationCosts store)
        :<|> withUser store (Journey.getJourney store domain)
        :<|> (\authorization command -> withUser store (\user -> Journey.commandJourney store domain user command) authorization)
        :<|> (\authorization draft -> withUser store (\_ -> generateAvatar draft) authorization)
        :<|> withUser store (Persona.listPersonas store)
        :<|> (\authorization draft -> withUser store (\user -> Persona.createPersona store user draft) authorization)
        :<|> (\ident authorization -> withUser store (\user -> Persona.getPersona store user ident) authorization)
        :<|> (\ident authorization draft -> withUser store (\user -> Persona.updatePersona store user ident draft) authorization)
        :<|> (\ident authorization -> withUser store (\user -> Persona.archivePersona store user ident) authorization)
        :<|> (\ident authorization -> withUser store (\user -> Persona.deleteDiary store user ident) authorization)
        :<|> (\ident authorization -> withUser store (\user -> Persona.selectPersona store user (maybe "" id authorization) ident) authorization)
        :<|> (\ident authorization -> withUser store (\user -> do
              _ <- Persona.selectPersona store user (maybe "" id authorization) ident
              Journey.getJourney store domain user {userPersonaId = Just ident}) authorization)
        :<|> (\ident authorization -> withUser store (\user -> Persona.questionContext store domain user ident) authorization)
        :<|> (\ident authorization -> withUser store (\user -> Persona.personaHistory store user ident) authorization)
        :<|> (\ident theme authorization -> withUser store (\user -> Persona.rejectTheme store user ident theme) authorization)
        :<|> pure (Health "ok" "tao-of-lila")
        :<|> (\authorization casting -> withUser store (\user -> withReadingConsent store user (interpretPrivateCasting library model casting)) authorization)
        :<|> liftIO freshCastingState
        :<|> (pure . nextCastingState)
        :<|> (pure . nextCastingLine)
        :<|> serveStaticClient staticDirectory

-- Replay engine facts before interpreting; never trust client-supplied hexagrams.
-- Authentication authorizes the provider call but creates no player records.
interpretPrivateCasting :: ReferenceLibrary -> ContemplationModel -> CastingState -> IO ModelResult
interpretPrivateCasting library model supplied = do
  context <- either (throwIO . InvalidInput) pure
    (buildPrivateContemplationContextWith (lookupReferenceHexagram library) supplied)
  outcome <- try (contemplate model context {contemplationCorpusVersion = Just (referenceVersion library)})
  either (throwIO . ExternalService . renderModelError) pure outcome

withUser :: Store -> (User -> IO a) -> Maybe Text -> Handler a
withUser store action authorization = do
  header <- maybe (throwError (renderStoreError InvalidSession)) pure authorization
  user <- runStore (authenticate store header)
  runStore (action user)

runStore :: IO a -> Handler a
runStore action = do
  outcome <- liftIO (try action)
  case outcome of
    Right value -> pure value
    Left storeError -> throwError (renderStoreError storeError)

renderStoreError :: StoreError -> ServerError
renderStoreError InvalidCredentials = err401 {errBody = encode (object ["error" .= ("User ID or password is incorrect" :: Text), "code" .= ("invalid_credentials" :: Text)])}
renderStoreError RateLimited = jsonError err429 "Too many attempts. Try again in 15 minutes."
renderStoreError InvalidSession = err401 {errBody = encode (object ["error" .= ("Your session is no longer valid. Please log in again." :: Text), "code" .= ("invalid_session" :: Text)])}
renderStoreError UsernameTaken = jsonError err409 "That username is already registered"
renderStoreError (InvalidInput message) = jsonError err400 message
renderStoreError (NotFound message) = jsonError err404 (message <> " not found")
renderStoreError (Conflict message) = jsonError err409 message
renderStoreError (CorruptData message) = jsonError err500 message
renderStoreError (ExternalService message) = jsonError err503 message

jsonError :: ServerError -> Text -> ServerError
jsonError base message = base {errBody = encode (object ["error" .= message])}

serveStaticClient :: FilePath -> Server Raw
-- Public assets have stable URLs, so browsers must revalidate between releases.
serveStaticClient staticDirectory = serveDirectoryWith ((defaultWebAppSettings staticDirectory)
  { ss404Handler = Just (serveIndex staticDirectory)
  , ssMaxAge = NoCache
  })

serveIndex :: FilePath -> Application
serveIndex staticDirectory request respond =
  respond $ responseFile status200
    [(hContentType, "text/html; charset=utf-8"), (hCacheControl, "no-cache")] file Nothing
  where
    file =
      case pathInfo request of
        "yarrow" : _ -> staticDirectory </> "yarrow" </> "index.html"
        "journey" : _ -> staticDirectory </> "journey" </> "index.html"
        _ -> staticDirectory </> "index.html"

createReading :: DomainData -> ReadingRequest -> Handler Reading
createReading domain request = case generateReading domain request of
  Right reading -> pure reading
  Left err -> throwError (jsonError err400 (renderReadingError err))

createInterpretation :: DomainData -> ReadingRequest -> Handler Interpretation
createInterpretation domain request = readingInterpretation <$> createReading domain request
