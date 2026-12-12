{-# LANGUAGE OverloadedStrings #-}

-- Public preview entry, isolated under /preview. Account authentication stays
-- in the normal API; the preview shell adds no invitation or identity gate.
module API.Preview (previewRouter) where

import qualified Data.ByteString as BS
import Network.HTTP.Types (status200, status303, status404, hLocation)
import Network.Wai (Middleware, Request(..), mapResponseHeaders, responseLBS)

previewRouter :: Middleware
previewRouter application request respond
  | pathInfo request == ["health"] = reply status200 [] "preview healthy"
  | otherwise = case pathInfo request of
      "preview":segments
        | null segments || segments == ["access"] ->
            reply status303 [(hLocation,"/preview/journey/")] ""
        | otherwise -> application
            request {pathInfo=segments,rawPathInfo=BS.drop 8 (rawPathInfo request)}
            (respond . protect)
      _ -> reply status404 [] "Not found"
  where
    protect = mapResponseHeaders (\headers ->
      ("X-Robots-Tag","noindex, nofollow, noarchive"):
      ("Cache-Control","no-store"):
      [h | h@(name,_)<-headers,name/="Cache-Control"])
    reply status headers body = respond (protect (responseLBS status headers body))
