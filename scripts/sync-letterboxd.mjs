import fs from 'node:fs'
import path from 'node:path'

const USERNAME = 'zainz21'
const RSS_URL = `https://letterboxd.com/${USERNAME}/rss/`
const OUT_PATH = path.resolve(import.meta.dirname, '../src/data/letterboxd.json')

function decodeHtml(str) {
  return str
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

function getTag(xml, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i')
  const match = xml.match(re)
  return match ? match[1].trim() : null
}

function parseRss(xml) {
  const itemMatches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
  const entries = []
  const lists = []

  for (const [, itemXml] of itemMatches) {
    const guid = getTag(itemXml, 'guid') ?? ''
    const title = decodeHtml(getTag(itemXml, 'title') ?? '')
    const link = getTag(itemXml, 'link') ?? ''
    const pubDate = getTag(itemXml, 'pubDate') ?? ''
    const rawDesc = getTag(itemXml, 'description') ?? ''
    const cdata = rawDesc.replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim()

    if (guid.startsWith('letterboxd-list-')) {
      const filmLinks = [...cdata.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([, href, name]) => ({
        title: decodeHtml(name.trim()),
        link: href,
      }))
      lists.push({
        id: guid,
        title,
        link,
        pubDate,
        films: filmLinks,
      })
      continue
    }

    const filmTitle = decodeHtml(getTag(itemXml, 'letterboxd:filmTitle') ?? title)
    const filmYear = getTag(itemXml, 'letterboxd:filmYear')
    const watchedDate = getTag(itemXml, 'letterboxd:watchedDate')
    const rewatch = getTag(itemXml, 'letterboxd:rewatch') === 'Yes'
    const liked = getTag(itemXml, 'letterboxd:memberLike') === 'Yes'
    const ratingRaw = getTag(itemXml, 'letterboxd:memberRating')
    const rating = ratingRaw ? Number(ratingRaw) : null
    const tmdbId = getTag(itemXml, 'tmdb:movieId')

    const posterMatch = cdata.match(/<img src="([^"]+)"/)
    const poster = posterMatch ? posterMatch[1] : null

    const hasSpoilers = /This review may contain spoilers/i.test(cdata)
    const paragraphs = [...cdata.matchAll(/<p>([\s\S]*?)<\/p>/g)]
      .map(([, p]) => p.trim())
      .filter((p) => !p.startsWith('<img ') && !/This review may contain spoilers/i.test(p))
      .map((p) => decodeHtml(p.replace(/<[^>]+>/g, '').trim()))
      .filter((p) => p.length > 0 && !/^Watched on [A-Z][a-z]+ [A-Z][a-z]+ \d+, \d{4}\.$/.test(p))

    entries.push({
      id: guid,
      filmTitle,
      filmYear: filmYear ? Number(filmYear) : null,
      watchedDate,
      pubDate,
      rating,
      liked,
      rewatch,
      hasSpoilers,
      review: paragraphs.length > 0 ? paragraphs.join('\n\n') : null,
      poster,
      link,
      tmdbId,
    })
  }

  return {
    username: USERNAME,
    profileUrl: `https://letterboxd.com/${USERNAME}/`,
    fetchedAt: new Date().toISOString(),
    entries,
    lists,
  }
}

async function fetchPosterFromFilmPage(url) {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const html = await res.text()
    const match = html.match(/https:\/\/a\.ltrbxd\.com\/resized\/film-poster\/[^"']+/)
    return match ? match[0] : null
  } catch {
    return null
  }
}

async function main() {
  const localFile = process.argv[2]
  let xml
  if (localFile) {
    xml = fs.readFileSync(localFile, 'utf8')
  } else {
    const res = await fetch(RSS_URL)
    if (!res.ok) throw new Error(`Failed to fetch ${RSS_URL}: ${res.status}`)
    xml = await res.text()
  }

  const data = parseRss(xml)

  // Preserve known posters by film slug across syncs so list posters never disappear
  let previousPosters = {}
  if (fs.existsSync(OUT_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'))
      for (const e of prev.entries ?? []) {
        const m = e.link?.match(/\/film\/([^/]+)\//)
        if (m && e.poster) previousPosters[m[1]] = e.poster
      }
      for (const l of prev.lists ?? []) {
        for (const f of l.films ?? []) {
          const m = f.link?.match(/\/film\/([^/]+)\//)
          if (m && f.poster) previousPosters[m[1]] = f.poster
        }
      }
    } catch {
      // ignore malformed previous file
    }
  }

  for (const e of data.entries) {
    const m = e.link?.match(/\/film\/([^/]+)\//)
    if (m && e.poster) previousPosters[m[1]] = e.poster
  }

  for (const l of data.lists) {
    for (const f of l.films) {
      const m = f.link?.match(/\/film\/([^/]+)\//)
      if (m && previousPosters[m[1]]) {
        f.poster = previousPosters[m[1]]
      } else if (!localFile && f.link) {
        const fetchedPoster = await fetchPosterFromFilmPage(f.link)
        if (fetchedPoster) {
          f.poster = fetchedPoster
          if (m) previousPosters[m[1]] = fetchedPoster
        }
      }
    }
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true })
  fs.writeFileSync(OUT_PATH, JSON.stringify(data, null, 2) + '\n')
  console.log(`Saved ${data.entries.length} films and ${data.lists.length} lists to ${OUT_PATH}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
