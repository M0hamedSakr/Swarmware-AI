export function Footer() {
  return (
    <footer className="border-t border-border-subtle bg-surface-white px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-xs text-text-secondary sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-text-main">
            SwarmWare <span className="text-brand-orange">AI</span>
          </span>
          <span className="text-text-muted">·</span>
          <span>Think Together. Move Smarter.</span>
        </div>

        <p className="text-center font-medium text-text-main">
          Project contributors: Mohamed Sakr &amp; Abdallah Abdin
        </p>
      </div>
    </footer>
  );
}
