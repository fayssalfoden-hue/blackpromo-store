/* Homepage / men / women: render the owner's bands for this page. */
(function () {
  'use strict';
  var page = (document.body.getAttribute('data-bp-page') || '').trim();
  if (!page) {
    // Fall back to the filename so the pages work even if the body attribute
    // is ever lost in a re-export.
    var f = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    page = f.indexOf('men') === 0 ? 'men' : f.indexOf('women') === 0 ? 'women' : 'home';
  }
  document.addEventListener('DOMContentLoaded', function () {
    BP.wireSearchBoxes();
    BP.renderBands(page);
  });
})();
