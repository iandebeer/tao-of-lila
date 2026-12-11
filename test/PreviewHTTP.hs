{-# LANGUAGE OverloadedStrings #-}
module PreviewHTTP (checkPreviewHTTP) where

import API.Preview (PreviewConfig(..), previewRouter)
import Control.Monad (unless)
import qualified Data.ByteString as BS
import qualified Data.ByteString.Char8 as B8
import Data.IORef (newIORef, readIORef, writeIORef)
import Network.HTTP.Types (status200, status303, status401, status404, hLocation)
import Network.Wai (defaultRequest, Request(..), responseLBS, responseStatus, responseHeaders)
import Network.Wai.Internal (ResponseReceived(..))

checkPreviewHTTP :: IO ()
checkPreviewHTTP = do
  let config=PreviewConfig "01234567890123456789012345678901"
      downstream request respond = respond (responseLBS status200 [] (if pathInfo request == ["game"] && rawPathInfo request == "/game" then "ok" else "wrong path"))
      application=previewRouter config downstream
      check request expected = do
        _ <- application request $ \response -> do
          unless (responseStatus response == expected) (fail "Preview access status mismatch")
          unless (lookup "X-Robots-Tag" (responseHeaders response) == Just "noindex, nofollow, noarchive") (fail "Preview must not be indexed")
          unless (lookup "Cache-Control" (responseHeaders response) == Just "no-store") (fail "Preview must not be cached")
          pure ResponseReceived
        pure ()
  mapM_ (\path -> check defaultRequest {pathInfo=path} status404) [["game"],["journey-session"],["personas"],["assets","private.png"],["preview-other","game"]]
  mapM_ (\path -> check defaultRequest {pathInfo="preview":path} status401) [[],["journey",""],["game"],["journey-session"],["personas"],["assets","private.png"]]
  check defaultRequest {pathInfo=["health"]} status200
  check defaultRequest {pathInfo=["preview","game"],requestHeaders=[("Cookie","leela_preview=9999999999.forged")]} status401
  check defaultRequest {pathInfo=["preview","access"],requestMethod="POST"} status401
  body <- newIORef "code=01234567890123456789012345678901"
  cookie <- newIORef Nothing
  let readBody=do value<-readIORef body;writeIORef body BS.empty;pure value
  _ <- application defaultRequest {pathInfo=["preview","access"],requestMethod="POST",requestBody=readBody} $ \response -> do
    unless (responseStatus response==status303 && lookup hLocation (responseHeaders response)==Just "/preview/journey/") (fail "Preview invitation exchange failed")
    writeIORef cookie (fmap (B8.takeWhile (/=';')) (lookup "Set-Cookie" (responseHeaders response)))
    pure ResponseReceived
  saved <- readIORef cookie >>= maybe (fail "No preview cookie") pure
  check defaultRequest {pathInfo=["preview","game"],rawPathInfo="/preview/game",requestHeaders=[("Cookie",saved)]} status200
  check defaultRequest {pathInfo=["preview","game"],requestHeaders=[("Cookie",saved<>"tampered")]} status401
  putStrLn "ok - preview prefix, invitation gate, signed cookie, forgery rejection, origin isolation and no-index/no-store"
