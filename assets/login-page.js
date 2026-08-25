/* Owner login. */
(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', function () {
    var email = document.getElementById('bp-email');
    var pass = document.getElementById('bp-password');
    var btn = document.getElementById('bp-login');
    var status = document.getElementById('bp-login-status');

    function say(msg, ok) {
      if (!status) return;
      status.textContent = msg;
      status.classList.remove('hidden');
      status.style.color = ok ? '' : '#ba1a1a';
    }

    function go(e) {
      if (e) e.preventDefault();
      var em = (email && email.value || '').trim();
      var pw = (pass && pass.value || '');
      if (!em || !pw) return say('الرجاء إدخال البريد الإلكتروني وكلمة المرور');
      say('جاري التحقق...', true);
      if (btn) btn.disabled = true;
      BPAuth.signIn(em, pw).then(function () {
        location.href = 'dashboard.html';
      }).catch(function (err) {
        console.error('[login]', err);
        say('البريد الإلكتروني أو كلمة المرور غير صحيحة');
        if (btn) btn.disabled = false;
      });
    }

    if (btn) btn.addEventListener('click', go);
    var form = document.querySelector('form');
    if (form) form.addEventListener('submit', go);
    if (pass) pass.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') go(e);
    });
  });
})();
