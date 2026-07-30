import './App.css'

const links = [
  { label: 'GitHub', href: 'https://github.com/ZainZ21' },
  { label: 'Email', href: 'mailto:zainzaman07@gmail.com' },
]

function App() {
  return (
    <main className="page">
      <header className="intro">
        <h1>Zain Zaman</h1>
        <p className="tagline">Personal site — work in progress.</p>
      </header>

      <section>
        <h2>About</h2>
        <p>
          Edit <code>src/App.tsx</code> to start building out this page.
        </p>
      </section>

      <section>
        <h2>Elsewhere</h2>
        <ul className="links">
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} target="_blank" rel="noreferrer">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

export default App
