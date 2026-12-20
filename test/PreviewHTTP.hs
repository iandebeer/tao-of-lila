{-# LANGUAGE OverloadedStrings #-}
module PreviewHTTP (checkPreviewHTTP) where

import API.Preview (previewRouter)
import qualified API.Server as API
import Data.Aeson (encode, object, (.=))
import qualified Data.ByteString.Lazy.Char8 as LBS
import Data.IORef (newIORef, atomicModifyIORef')
import Control.Monad (unless)
import qualified Data.Text as T
import qualified Data.Text.Encoding as TE
import Domain.Loading (loadDomainData)
import Domain.Reference (loadReferenceLibrary)
import Domain.StateView (loadStateCatalog)
import Interpretation.ContemplationModel (disabledContemplationModel)
import Network.HTTP.Types (status200, status303, status401, status404, hLocation)
import Network.Wai (defaultRequest, Request(..), responseLBS, responseStatus, responseHeaders)
import Network.Wai.Internal (ResponseReceived(..))
import Persistence.Postgres (newStore)

checkPreviewHTTP :: IO ()
checkPreviewHTTP = do
  let downstream request respond = respond (responseLBS status200 []
        (if pathInfo request == ["game"] && rawPathInfo request == "/game" then "ok" else "page"))
      application=previewRouter downstream
      check app request expected = do
        _ <- app request {rawPathInfo=TE.encodeUtf8 ("/" <> T.intercalate "/" (pathInfo request))} $ \response -> do
          unless (responseStatus response == expected) (fail ("Preview access status mismatch at " <> show (pathInfo request) <> ": " <> show (responseStatus response) <> " expected " <> show expected))
          unless (lookup "X-Robots-Tag" (responseHeaders response) == Just "noindex, nofollow, noarchive") (fail "Preview must not be indexed")
          unless (lookup "Cache-Control" (responseHeaders response) == Just "no-store") (fail "Preview must not be cached")
          pure ResponseReceived
        pure ()
  mapM_ (\path -> check application defaultRequest {pathInfo=path} status404)
    [["game"],["journey-session"],["personas"],["assets","private.png"],["preview-other","game"]]
  mapM_ (\path -> check application defaultRequest {pathInfo="preview":path} status200)
    [["journey",""],["assets","deck","splash.webp"]]
  check application defaultRequest {pathInfo=["health"]} status200
  mapM_ (\path -> do
    _ <- application defaultRequest {pathInfo=path} $ \response -> do
      unless (responseStatus response==status303 && lookup hLocation (responseHeaders response)==Just "/preview/journey/")
        (fail "Preview entry must open the app without a code")
      pure ResponseReceived
    pure ()) [["preview"],["preview","access"]]
  -- Exercise real Servant authentication without a database: removing the outer
  -- gates must not expose account-owned personas or journey records.
  domain <- loadDomainData "data" >>= either (fail . show) pure
  library <- loadReferenceLibrary "data/references/library.json" >>= either fail pure
  catalog <- loadStateCatalog "data/state-views.json" >>= either fail pure
  let pageFacts = API.monkPageReferences catalog (object ["view" .= object ["tileId" .= (32 :: Int), "primary" .= (42 :: Int), "resulting" .= (21 :: Int)]])
      wire = LBS.unpack (encode pageFacts)
  unless (all (\term -> T.pack term `T.isInfixOf` T.pack wire) ["Anahata","Ajna","Beyond the chakras","centralAxis","rowFrameworks","textJudgmentChinese","textImageChinese","upperTrigram","lowerTrigram","nuclear","Mahar-loka"])
    (fail "Monk page context must include canonical tile and bilingual casting sources")
  let realApp=previewRouter (API.app "app/public" library domain catalog (newStore "") disabledContemplationModel)
  mapM_ (\path -> check realApp defaultRequest {pathInfo="preview":path} status200)
    [["journey",""],["journey","app.js"],["state-views"]]
  mapM_ (\path -> check realApp defaultRequest {pathInfo="preview":path} status401)
    [["game"],["personas"],["journey-session"],["account-preferences"]]
  check realApp defaultRequest {pathInfo=["preview","game","casting","new"],requestMethod="POST"} status401
  body <- newIORef "{\"scene\":\"The bell\",\"question\":\"Who is there?\"}"
  let guarded = previewRouter (API.monkRouter catalog (newStore "") Nothing downstream)
  check guarded defaultRequest {pathInfo=["preview","monk"],requestMethod="POST",
    requestHeaders=[("Content-Type","application/json")],
    requestBody=atomicModifyIORef' body (\chunk -> ("",chunk))} status401
  putStrLn "ok - public preview entry and assets, normal account authentication, prefix isolation and no-index/no-store"
