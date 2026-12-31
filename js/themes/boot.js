// Runs synchronously in <head> before the page is painted. It applies the saved theme
// and starts loading its stylesheet so the wrong theme is never shown first.
(function () {
  var root = document.documentElement;
  var id = 'classic';
  try {
    var raw = localStorage.getItem('solitaire.settings');
    var settings = raw ? JSON.parse(raw) : null;
    var saved = settings && typeof settings === 'object' ? settings.theme : null;
    if (typeof saved === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(saved)) id = saved;
  } catch (error) {
    // Blocked storage or damaged settings: Classic is the safe start.
  }
  root.setAttribute('data-theme', id);
  if (id === 'classic') return;
  document.write(
    '<link rel="stylesheet" href="assets/themes/' + id + '/theme.css" data-theme-css="' + id +
    '" data-theme-boot="loading" onload="this.dataset.themeBoot=\'loaded\'" ' +
    'onerror="this.dataset.themeBoot=\'error\'">'
  );
})();
