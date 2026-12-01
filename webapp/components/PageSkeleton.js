// Esqueleto de carga compartido por los loading.js. Server component, sin JS.
// Muestra la barra superior y bloques con shimmer al instante, mientras el servidor
// termina de calcular la página (en móvil evita la pantalla en blanco).
export default function PageSkeleton({ variant = 'list', title = true }) {
  const bar = (w, h = 14, extra = {}) => (
    <div className="sk" style={{ width: w, height: h, borderRadius: 8, ...extra }} />
  )
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }} aria-busy="true" aria-live="polite">
      <style>{`
        .sk { background: linear-gradient(90deg, var(--surface-2) 25%, var(--surface-3) 37%, var(--surface-2) 63%); background-size: 400% 100%; animation: sk-sh 1.4s ease infinite; }
        @keyframes sk-sh { 0% { background-position: 100% 50% } 100% { background-position: 0 50% } }
        @media (prefers-reduced-motion: reduce) { .sk { animation: none } }
        .sk-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
      `}</style>

      <div style={{ position: 'sticky', top: 0, zIndex: 50, background: 'var(--nav-bg)', borderBottom: '1px solid var(--border)', height: 52, display: 'flex', alignItems: 'center', padding: '0 16px' }}>
        <span style={{ fontSize: 14, fontWeight: 900, color: 'var(--text-strong)' }}>EverDiv</span>
      </div>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '22px 16px' }}>
        {title && <div style={{ display: 'grid', gap: 10, marginBottom: 22 }}>{bar(220, 26)}{bar('min(420px, 80%)', 12)}</div>}

        {variant === 'cards' && (
          <div className="sk-grid">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 14, padding: 14, display: 'grid', gap: 10, background: 'var(--surface)' }}>
                {bar('55%', 16)}{bar('35%', 11)}{bar('100%', 44, { borderRadius: 10 })}
              </div>
            ))}
          </div>
        )}

        {variant === 'list' && (
          <div style={{ display: 'grid', gap: 8 }}>
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--surface)' }}>
                {bar(34, 34, { borderRadius: 999, flexShrink: 0 })}
                <div style={{ flex: 1, display: 'grid', gap: 7 }}>{bar('50%', 13)}{bar('30%', 10)}</div>
                {bar(48, 22)}
              </div>
            ))}
          </div>
        )}

        {variant === 'detail' && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {bar(52, 52, { borderRadius: 999, flexShrink: 0 })}
              <div style={{ display: 'grid', gap: 8, flex: 1 }}>{bar('45%', 20)}{bar('28%', 12)}</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
              {Array.from({ length: 4 }).map((_, i) => <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: 'var(--surface)', display: 'grid', gap: 8 }}>{bar('60%', 11)}{bar('45%', 22)}</div>)}
            </div>
            {bar('100%', 220, { borderRadius: 14 })}
            {bar('100%', 140, { borderRadius: 14 })}
          </div>
        )}

        {variant === 'dashboard' && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              {Array.from({ length: 4 }).map((_, i) => <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: 'var(--surface)', display: 'grid', gap: 8 }}>{bar('55%', 11)}{bar('70%', 24)}</div>)}
            </div>
            {bar('100%', 260, { borderRadius: 14 })}
            {bar('100%', 180, { borderRadius: 14 })}
          </div>
        )}
      </div>
    </div>
  )
}
