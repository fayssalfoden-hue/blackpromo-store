/* Owner authentication against Supabase Auth.
 *
 * No password is ever stored in this codebase. The owner account lives in
 * Supabase Auth (hashed there); this file only exchanges the typed password
 * for a short-lived access token held in sessionStorage, so closing the tab
 * ends the session.
 */
(function (global) {
  'use strict';
  var CFG = global.BP_CONFIG || {};
  var KEY = 'bp_session';

  function save(session) {
    try { sessionStorage.setItem(KEY, JSON.stringify(session)); } catch (e) {}
  }
  function load() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function clear() {
    try { sessionStorage.removeItem(KEY); } catch (e) {}
  }

  function signIn(email, password) {
    return fetch(CFG.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { apikey: CFG.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, password: password })
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error(j.error_description || j.msg || j.error || 'login failed');
        return j;
      });
    }).then(function (j) {
      save(j);
      global.BP_TOKEN = j.access_token;
      return j;
    });
  }

  // Attach the owner token so RLS sees an authenticated user.
  function adopt() {
    var s = load();
    if (s && s.access_token) { global.BP_TOKEN = s.access_token; return true; }
    return false;
  }

  function requireOwner(redirect) {
    if (!adopt()) { location.replace(redirect || 'login.html'); return false; }
    return true;
  }

  function signOut() { clear(); global.BP_TOKEN = null; }

  global.BPAuth = {
    signIn: signIn, signOut: signOut, adopt: adopt,
    requireOwner: requireOwner, session: load
  };
})(window);
