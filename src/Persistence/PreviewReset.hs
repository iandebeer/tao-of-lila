{-# LANGUAGE OverloadedStrings #-}
module Persistence.PreviewReset (PreviewResetResult (..), resetPreviewActivities) where

import Control.Exception (throwIO)
import Control.Monad (unless)
import Data.Int (Int64)
import Data.Text (Text)
import qualified Data.Text as T
import Database.PostgreSQL.Simple
import Persistence.Postgres (Store, StoreError (..), withStore)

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
