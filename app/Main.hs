{-# LANGUAGE OverloadedStrings #-}
module Main
  ( main
  )
where

import API.Server (app, monkRouter)
import API.Preview (previewRouter)
import Database.PostgreSQL.Simple (query_, Only(..))
import API.Admin (AdminConfig(..), adminRouter, validOrigin)
import Domain.Reference (loadReferenceLibrary)
import Persistence.Reference (installReferenceLibrary)
import Domain.StateView (loadStateCatalog)
import qualified Data.ByteString.Char8 as B8
import qualified Data.Text as T
import Domain.Loading (DataLoadError (..), loadDomainData)
import Network.Wai.Handler.Warp (run)
import Interpretation.ContemplationModel (disabledContemplationModel)
import Interpretation.OpenAI (OpenAIConfig (..), openAIContemplationModel, openAIMonk)
import Persistence.Postgres (resetPreviewActivities, migrate, newStore, withStore)
import System.Environment (lookupEnv)
import Text.Read (readMaybe)

main :: IO ()
main = do
  previewMode <- lookupEnv "LEELA_PREVIEW"
  previewEnabled <- case previewMode of
    Just "1" -> pure True
    Just "0" -> pure False
    Nothing -> pure False
    _ -> fail "LEELA_PREVIEW must be unset, 0 or 1"
  rawResetKey <- lookupEnv "LEELA_PREVIEW_ACTIVITY_RESET"
  mainResetKey <- lookupEnv "LEELA_MAIN_LAUNCH_RESET"
  let resetKey = case rawResetKey of Just "" -> Nothing; other -> other
  case (previewEnabled, resetKey) of
    (False, Just _) -> fail "LEELA_PREVIEW_ACTIVITY_RESET requires LEELA_PREVIEW=1"
    _ -> pure ()
  case (previewEnabled, mainResetKey) of
    (True, Just _) -> fail "LEELA_MAIN_LAUNCH_RESET requires main mode"
    _ -> pure ()
  port <- resolvePort
  loaded <- loadDomainData "data"
  case loaded of
    Left err -> fail (show (renderDataLoadError err))
    Right domain -> do
      stateCatalog <- loadStateCatalog "data/state-views.json" >>= either fail pure
      databaseUrl <- resolveDatabaseUrl
      let store = newStore (B8.pack databaseUrl)
      library <- loadReferenceLibrary "data/references/library.json" >>= either fail pure
      case previewEnabled of
        False -> pure ()
        True -> do
          isolated <- withStore store (\connection -> query_ connection "SELECT current_database()" :: IO [Only String])
          if isolated == [Only "leela_preview"] then pure ()
            else fail "Preview refuses to migrate or use any database except leela_preview"
      migrate store
      case resetKey of
        Nothing -> pure ()
        Just key -> do
          outcome <- resetPreviewActivities store (T.pack key)
          putStrLn ("Preview activity reset " <> key <> ": " <> show outcome)
      case mainResetKey of
        Nothing -> pure ()
        Just key -> do
          -- The promoted database retains its existing name and accounts.
          -- The reset refuses other databases and records an atomic release receipt.
          outcome <- resetPreviewActivities store (T.pack key)
          putStrLn ("Main launch journey reset " <> key <> ": " <> show outcome)
      withStore store (\connection -> installReferenceLibrary connection library)
      config <- resolveOpenAIConfig
      model <- maybe (pure disabledContemplationModel) openAIContemplationModel config
      monk <- traverse openAIMonk config
      putStrLn ("The Tao of Leela API listening on port " <> show port)
      origin <- lookupEnv "ADMIN_ORIGIN"
      setupToken <- lookupEnv "ADMIN_SETUP_TOKEN"
      admin <- case origin of
        Nothing -> pure Nothing
        Just value | validOrigin (T.pack value) -> pure (Just (AdminConfig (T.pack value) (T.pack (maybe "" id setupToken))))
        _ -> fail "ADMIN_ORIGIN must be a lowercase HTTPS origin without a path or port"
      let publicApp = monkRouter stateCatalog store monk (app "app/public" library domain stateCatalog store model)
      run port (case previewEnabled of
        True -> previewRouter publicApp
        False -> adminRouter admin store "app/admin" publicApp)

resolvePort :: IO Int
resolvePort = do
  maybePort <- lookupEnv "PORT"
  pure $
    case maybePort >>= readMaybe of
      Just port -> port
      Nothing -> 8080

resolveDatabaseUrl :: IO String
resolveDatabaseUrl = do
  configured <- lookupEnv "DATABASE_URL"
  pure (maybe "postgresql://tao:tao@localhost:5432/tao_of_lila" id configured)

resolveOpenAIConfig :: IO (Maybe OpenAIConfig)
resolveOpenAIConfig = do
  apiKey <- lookupEnv "OPENAI_API_KEY"
  modelName <- lookupEnv "OPENAI_MODEL"
  outputLimit <- lookupEnv "OPENAI_MAX_OUTPUT_TOKENS"
  maxOutput <- case outputLimit of
    Nothing -> pure 16000
    Just raw -> case readMaybe raw of
      Just n | n > 0 -> pure n
      _ -> fail "OPENAI_MAX_OUTPUT_TOKENS must be a positive integer"
  inputRate <- resolveIntEnv "OPENAI_INPUT_COST_MICROS_PER_MILLION"
  cachedInputRate <- resolveIntEnv "OPENAI_CACHED_INPUT_COST_MICROS_PER_MILLION"
  outputRate <- resolveIntEnv "OPENAI_OUTPUT_COST_MICROS_PER_MILLION"
  case apiKey of
    Nothing -> pure Nothing
    Just key -> pure $ Just OpenAIConfig
      { openAIApiKey = T.pack key
      , openAIModelName = T.pack (maybe "gpt-6.1-terra" id modelName)
      , openAIMaxOutputTokens = maxOutput
      , openAIInputCostMicrosPerMillion = inputRate
      , openAICachedInputCostMicrosPerMillion = cachedInputRate
      , openAIOutputCostMicrosPerMillion = outputRate
      }

resolveIntEnv :: String -> IO Int
resolveIntEnv name = do
  configured <- lookupEnv name
  pure (maybe 0 id (configured >>= readMaybe))
