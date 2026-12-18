import { useMemo, useState } from 'react';
import {
  CATALOG_SINGER_COUNT,
  CATALOG_VARIANT_COUNT,
  VOICE_CATALOG,
  filterCatalog,
  safeExternalUrl,
  singerAltNames,
  singerTags,
  type CatalogSinger,
  type CatalogVariant,
} from '../data/catalog';
import { ChevronDownIcon, CloseIcon, ExternalLinkIcon, SearchIcon } from './Icons';

function VariantLinks({ variant }: { variant: CatalogVariant }) {
  const page = safeExternalUrl(variant.downloadPageUrl);
  const file = safeExternalUrl(variant.fileUrl);

  if (!page && !file) {
    return <span className="variant-no-link">No public link</span>;
  }

  return (
    <span className="variant-links">
      {page && (
        <a href={page} target="_blank" rel="noreferrer">
          Download page
          <ExternalLinkIcon size={11} />
        </a>
      )}
      {file && (
        <a href={file} target="_blank" rel="noreferrer">
          File link
          <ExternalLinkIcon size={11} />
        </a>
      )}
    </span>
  );
}

function SingerRow({
  singer,
  expanded,
  onToggle,
}: {
  singer: CatalogSinger;
  expanded: boolean;
  onToggle: () => void;
}) {
  const tags = singerTags(singer);
  const altNames = singerAltNames(singer);
  const homepage = safeExternalUrl(singer.homepageUrl);
  const ownerLine = singer.owners.length > 0 ? singer.owners.join(', ') : 'Unknown owner';

  return (
    <article className={`library-row${expanded ? ' is-open' : ''}`}>
      <button
        type="button"
        className="library-row-head"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span className="library-avatar" aria-hidden="true">
          {singer.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="library-row-copy">
          <span className="library-row-title">
            <strong>{singer.name}</strong>
            {altNames.length > 0 && <span className="library-alt">{altNames.join(' · ')}</span>}
          </span>
          <span className="library-row-meta">
            {ownerLine}
            <span aria-hidden="true"> · </span>
            {singer.variants.length} {singer.variants.length === 1 ? 'variant' : 'variants'}
          </span>
          {tags.length > 0 && (
            <span className="library-tags">
              {tags.slice(0, 4).map((tag) => (
                <span key={tag} className="library-tag">
                  {tag}
                </span>
              ))}
              {tags.length > 4 && <span className="library-tag is-more">+{tags.length - 4}</span>}
            </span>
          )}
        </span>
        <ChevronDownIcon size={16} className="library-chevron" />
      </button>

      {expanded && (
        <div className="library-details">
          {singer.authors.length > 0 && (
            <p className="library-detail-line">
              <span>Authors</span> {singer.authors.join(', ')}
            </p>
          )}
          {homepage && (
            <p className="library-detail-line">
              <span>Homepage</span>{' '}
              <a href={homepage} target="_blank" rel="noreferrer">
                {homepage.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                <ExternalLinkIcon size={11} />
              </a>
            </p>
          )}
          <div className="variant-list">
            {singer.variants.map((variant) => (
              <div key={variant.id} className="variant-row">
                <div className="variant-copy">
                  <strong>{variant.name}</strong>
                  {variant.tags.length > 0 && (
                    <span className="variant-tags">{variant.tags.join(' · ')}</span>
                  )}
                </div>
                <VariantLinks variant={variant} />
              </div>
            ))}
          </div>
          <p className="library-detail-note">
            External voicebank. Check its license and engine before you use it. LumaVox does not
            play this voicebank.
          </p>
        </div>
      )}
    </article>
  );
}

export function VoiceLibrary() {
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const filtered = useMemo(() => filterCatalog(query), [query]);
  const variantTotal = useMemo(
    () => filtered.reduce((total, singer) => total + singer.variants.length, 0),
    [filtered],
  );
  const sourceUrl = safeExternalUrl(VOICE_CATALOG.source);

  return (
    <section id="voice-library" className="library-section" aria-label="Voice library">
      <div className="library-head">
        <div className="library-heading">
          <span className="card-kicker">VOICE LIBRARY</span>
          <h2>Existing singing voices from GitHub</h2>
        </div>
        <span className="library-count">
          {filtered.length} of {CATALOG_SINGER_COUNT} singers · {variantTotal} of{' '}
          {CATALOG_VARIANT_COUNT} variants
        </span>
      </div>

      <p className="library-intro">
        Luma is the only built-in voice. This list comes from the OpenUtau SVS Index on GitHub. Each
        entry links to its own voicebank and has its own license and engine.
      </p>

      <label className="library-search">
        <SearchIcon size={16} />
        <input
          type="search"
          value={query}
          placeholder={`Search ${CATALOG_SINGER_COUNT} singers, ${CATALOG_VARIANT_COUNT} variants, owners, or tags…`}
          aria-label="Search the GitHub voice library"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button
            type="button"
            className="library-clear"
            aria-label="Clear search"
            onClick={() => setQuery('')}
          >
            <CloseIcon size={14} />
          </button>
        )}
      </label>

      {filtered.length === 0 ? (
        <div className="library-empty">
          <strong>No singers match “{query.trim()}”.</strong>
          <span>Try a singer name, an owner, a language tag like “ja”, or “vocaloid”.</span>
        </div>
      ) : (
        <div className="library-list">
          {filtered.map((singer) => (
            <SingerRow
              key={singer.id}
              singer={singer}
              expanded={expandedId === singer.id}
              onToggle={() => setExpandedId((current) => (current === singer.id ? null : singer.id))}
            />
          ))}
        </div>
      )}

      <p className="library-source">
        Source:{' '}
        {sourceUrl ? (
          <a href={sourceUrl} target="_blank" rel="noreferrer">
            {VOICE_CATALOG.sourceName}
            <ExternalLinkIcon size={11} />
          </a>
        ) : (
          VOICE_CATALOG.sourceName
        )}{' '}
        · {VOICE_CATALOG.license} · updated {VOICE_CATALOG.updated}. Voicebank names and links belong
        to their owners.
      </p>
    </section>
  );
}
