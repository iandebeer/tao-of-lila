{-# LANGUAGE OverloadedStrings #-}

-- A separate preview process: protect its entire UI and API, strip only the
-- exact preview prefix, and never expose the legacy API at the origin root.
module API.Preview (PreviewConfig(..), previewRouter) where

import Crypto.Hash (SHA256)
import Crypto.MAC.HMAC (HMAC, hmac)
import Data.ByteArray (constEq)
import Data.ByteArray.Encoding (convertToBase, Base(Base16))
import qualified Data.ByteString as BS
import qualified Data.ByteString.Char8 as B8
import qualified Data.ByteString.Lazy as LBS
import Data.Maybe (fromMaybe)
import Data.Time.Clock.POSIX (getPOSIXTime)
import Network.HTTP.Types (status200, status303, status401, status404, status405, hContentType, hLocation, parseQuery)
import Network.Wai (Middleware, Request(..), mapResponseHeaders, responseLBS, strictRequestBody)
import Text.Read (readMaybe)

data PreviewConfig = PreviewConfig { previewAccessKey :: BS.ByteString }

previewRouter :: PreviewConfig -> Middleware
previewRouter config application request respond
  | pathInfo request == ["health"] = reply status200 [] "preview gate healthy"
  | otherwise = case pathInfo request of
      "preview":segments -> do
        now <- floor <$> getPOSIXTime
        let cookies = map (B8.dropWhile (== ' ')) (B8.split ';' (fromMaybe "" (lookup "Cookie" (requestHeaders request))))
            supplied = fromMaybe "" (lookup "leela_preview" [let (k,v)=B8.break (=='=') c in (k,BS.drop 1 v) | c<-cookies])
            valid = validSession config now supplied
        if segments == ["access"] && requestMethod request == "POST" then do
          body <- strictRequestBody request
          -- Access codes are random invitations, never player passwords.
          let key = fromMaybe "" (lookup "code" (parseQuery (LBS.toStrict body)) >>= id)
          if BS.length key >= 32 && constEq key (previewAccessKey config)
            then reply status303 [(hLocation,"/preview/journey/"),("Set-Cookie","leela_preview="<>session config (now+28800)<>"; Path=/preview; Secure; HttpOnly; SameSite=Strict; Max-Age=28800")] ""
            else reply status401 [(hContentType,"text/html; charset=utf-8")] loginPage
        else if not valid then
          if requestMethod request `elem` ["GET","HEAD"] && (null segments || segments == ["journey"] || segments == ["journey",""])
            then reply status401 [(hContentType,"text/html; charset=utf-8")] loginPage
            else reply status401 [(hContentType,"application/json")] "{\"error\":\"Restricted preview access required\"}"
        else if null segments then reply status303 [(hLocation,"/preview/journey/")] ""
        else if segments == ["access"] then reply status405 [] "Method not allowed"
        else application request {pathInfo=segments,rawPathInfo=BS.drop 8 (rawPathInfo request)} (respond . protect)
      _ -> reply status404 [] "Not found"
  where
    protect = mapResponseHeaders (\headers -> ("X-Robots-Tag","noindex, nofollow, noarchive"):("Cache-Control","no-store"):[h | h@(name,_)<-headers,name/="Cache-Control"])
    reply status headers body = respond (protect (responseLBS status headers body))

session :: PreviewConfig -> Integer -> BS.ByteString
session config expires = let expiry=B8.pack (show expires) in expiry<>"."<>signature config expiry

signature :: PreviewConfig -> BS.ByteString -> BS.ByteString
signature config value = convertToBase Base16 (hmac (previewAccessKey config) value :: HMAC SHA256)

validSession :: PreviewConfig -> Integer -> BS.ByteString -> Bool
validSession config now value = case B8.split '.' value of
  [expiry,mac] -> case readMaybe (B8.unpack expiry) of
    Just expires -> expires > now && expires <= now+28800 && constEq mac (signature config expiry)
    Nothing -> False
  _ -> False

loginPage :: LBS.ByteString
loginPage = "<!doctype html><html lang=en><meta name=viewport content='width=device-width,initial-scale=1'><meta name=robots content='noindex,nofollow'><title>Restricted Leela preview</title><style>body{max-width:30rem;margin:12vh auto;padding:1.5rem;background:#f8f1df;color:#352d22;font:18px Georgia}input,button{display:block;margin:1rem 0;padding:.8rem;width:100%;box-sizing:border-box}</style><h1>Restricted Leela preview</h1><p>For Ian and the invited test group. Enter your preview access code, then sign in with your separate preview game account.</p><form action='/preview/access' method=post><label for=code>Preview access code</label><input id=code name=code type=password required autocomplete=off><button>Enter preview</button></form></html>"
