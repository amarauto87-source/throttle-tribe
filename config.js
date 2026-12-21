// ============================================================
//  Throttle Tribe by Amar Autos — settings
//  SETUP.md explains where each value comes from.
// ============================================================
window.RIDE_CONFIG = {
  // 1) Firebase (free): Project settings > General > Your apps > Web app > config
  firebase: {
    apiKey: "AIzaSyBypsmUiO_zixj95trn0GtJzBSv-EzuWmA",
    authDomain: "throttle-tribe-7d224.firebaseapp.com",
    databaseURL: "https://throttle-tribe-7d224-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "throttle-tribe-7d224",
    appId: "1:44356355939:web:16f3e737d11301c5187556"
  },

  // 2) Agora (free minutes every month) for the voice radio. Leave empty to turn the radio off.
  agoraAppId: "9ff6d55147a84f05a5654646d378425c",

  // 3) Optional: YouTube Data API key, to search songs by name.
  //    Without it, riders paste a YouTube link to play a song.
  youtubeApiKey: "AIzaSyA4dFKjBs8LTdzYpWNCZiDLuPmiQvE89ds",

  // 4) Optional: the public web link of the app (for example your Netlify link).
  //    Invites sent from the Android app include this link. Leave empty to send only the ride code.
  publicUrl: "https://amarauto87-source.github.io/throttle-tribe/",

  // App name shown everywhere in the app
  appName: "Throttle Tribe",

  // Dealer name shown on the summary card and invites
  brand: "Amar Autos",
  dealerLine: "Authorized Royal Enfield Dealer",
  brandLine: "East Delhi",

  // Alert when a rider falls this far behind the group (metres)
  behindAlertMeters: 2000
};
