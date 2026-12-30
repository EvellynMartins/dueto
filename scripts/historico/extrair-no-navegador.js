// Cole no console (DevTools) da aba LOGADA do app original, em qualquer tela do app.
// Só LÊ o que o usuário logado vê; não chama a API diretamente nem grava nada na origem.
// Antes: node scripts/historico/receptor-local.mjs <pasta-extracao>   (porta 8801, grava em disco)
// Cada mês é salvo ao terminar (a página pode recarregar sozinha por atualização do PWA).
// Telas: despesas, receitas (2026+2027, p/ parcelas e recorrências), orcamento e acerto (2026).
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const MES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']
  const main = () => document.querySelector('main')
  const setMonth = (m) => { const i = document.querySelector('input[type=month]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, m); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) }
  // A carga leva ~9 s: espera "Carregando" sumir e o texto estabilizar (senão lê o mês anterior).
  const settled = async (label) => { for (let k = 0; k < 80; k++) { const t = main()?.innerText || ''; if (!/Carregando/.test(t) && t.toLowerCase().includes(label)) { await sleep(1500); const t2 = main()?.innerText || ''; if (t2 === t && !/Carregando/.test(t2)) return t2 } await sleep(500) } return main()?.innerText || '' }
  const rows = () => [...main().querySelectorAll('li.row')].map((li) => { const s = li.querySelector('strong'); const b = s.querySelector('.badge'); return { titulo: [...s.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim(), badge: b ? b.textContent.trim() : '', badgeTitle: b ? b.title : '', valor: li.querySelector('.row-valor')?.textContent.replace(/\u00a0/g, ' ').trim(), meta: [...li.querySelectorAll('.row-meta span')].map((x) => x.textContent.trim()) } })
  const save = (name, obj) => fetch('http://127.0.0.1:8801/save?name=' + name, { method: 'POST', body: JSON.stringify(obj) }).then((r) => r.text())
  const plano = [['despesas', [2026, 2027]], ['receitas', [2026, 2027]], ['orcamento', [2026]], ['acerto', [2026]]]
  for (const [pg, anos] of plano) for (const ano of anos) {
    location.hash = '#/' + pg; await sleep(1500)
    let prev = null
    for (let mm = 1; mm <= 12; mm++) {
      const ym = `${ano}-${String(mm).padStart(2, '0')}`
      setMonth(ym)
      let txt = await settled(`${MES[mm - 1]}/${ano}`), tries = 0
      while (prev !== null && txt === prev && tries < 3) { tries++; await sleep(8000); txt = await settled(`${MES[mm - 1]}/${ano}`) }
      const rec = { pagina: pg, competencia: ym, texto: txt, repetidoDoMesAnterior: prev !== null && txt === prev }
      if (pg === 'despesas' || pg === 'receitas') rec.rows = rows()
      await save(`${pg}-${ym}.json`, rec); prev = txt
      console.log(pg, ym, rec.rows ? rec.rows.length : '-', rec.repetidoDoMesAnterior ? 'REPETIDO' : '')
    }
  }
  // Investimentos não filtram por mês: uma leitura só.
  location.hash = '#/investimentos'
  for (let k = 0; k < 60; k++) { await sleep(1000); const t = main()?.innerText || ''; if (!/Carregando/.test(t) && /Saldos/.test(t) && /Aportes/.test(t)) { await sleep(1500); break } }
  await save('investimentos.json', { texto: main().innerText })
  console.log('FIM')
})()
