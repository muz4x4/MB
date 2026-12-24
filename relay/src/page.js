// The relay's own page: is it on, and the owner's switch
export default `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Race relay switch</title>
<style>
  body{margin:0;background:#171a1c;color:#f3f1ec;font:17px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  main{max-width:420px;margin:0 auto;padding:40px 24px}h1{font-size:26px;margin:0 0 4px}#state{font-size:20px;font-weight:700;margin:14px 0}.on{color:#5fd38a}.off{color:#ff8a80}
  label{display:block;margin:18px 0 6px}input{box-sizing:border-box;width:100%;height:50px;padding:0 14px;border-radius:12px;border:1px solid #777;background:#0b0b0b;color:#fff;font:inherit}
  button{width:100%;height:52px;margin-top:14px;border:0;border-radius:12px;background:#ffb02e;color:#221700;font:inherit;font-weight:800}button:disabled{opacity:.5}#msg{min-height:1.5em;margin-top:14px}[hidden]{display:none}
</style></head><body><main>
<h1>Muz 4x4 race relay</h1><div id="state" role="status">Checking…</div>
<form id="f" hidden><p id="why"></p><label for="code">Your switch code</label><input id="code" type="password" autocomplete="current-password" minlength="6" maxlength="64" required>
<div id="twice"><label for="again">Type it again</label><input id="again" type="password" autocomplete="new-password" maxlength="64"></div><button id="go"></button></form><p id="msg" role="status"></p>
</main><script>
  const $ = id => document.getElementById(id); let s = null;
  function show(d) { s = d; $('state').textContent = !d.set ? 'Not set up yet' : d.on ? 'The relay is ON' : 'The relay is OFF'; $('state').className = d.on ? 'on' : 'off'; $('f').hidden = false; $('twice').hidden = d.set; $('why').textContent = d.set ? '' : 'Choose a code of 6 or more characters that only you know. You will need it to turn racing on and off.'; $('go').textContent = !d.set ? 'Save the code and turn on' : d.on ? 'Turn off' : 'Turn on'; }
  const ask = async o => { const r = await fetch('/switch', o); return r.json(); };
  $('f').onsubmit = async e => { e.preventDefault(); const code = $('code').value, first = !s.set; if (first && code !== $('again').value) { $('msg').textContent = 'The two codes are different. Type them again.'; return; }
    $('go').disabled = true; $('msg').textContent = ''; try { const d = await ask({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, on: !s.on }) }); show(d); $('msg').textContent = d.error || (first ? 'Saved. Racing is on.' : d.on ? 'Racing is on.' : 'Racing is off. A race in progress ends within half a minute.'); if (!d.error) $('code').value = $('again').value = ''; } catch (x) { $('msg').textContent = 'The relay did not answer. Check the internet and try again.'; } $('go').disabled = false; };
  ask().then(show).catch(() => { $('state').textContent = 'The relay did not answer. Reload the page to try again.'; });
</script></body></html>`;
