(function () {
var units = document.querySelectorAll('ins.adsbygoogle');
if (!units.length) return;
window.adsbygoogle = window.adsbygoogle || [];
for (var i = 0; i < units.length; i += 1) {
if (units[i].getAttribute('data-adsbygoogle-status')) continue;
try {
window.adsbygoogle.push({});
} catch (error) {
return;
}
}
})();