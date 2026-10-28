/** The soft moving glass background behind every screen (pure CSS, no scripts) */
export function GlassBackdrop() {
  return (
    <div aria-hidden className="hg-bg">
      <div className="hg-blob hg-drift-a -top-10 -left-16 size-72 bg-[radial-gradient(circle,#b7cc7c_0%,rgba(183,204,124,0)_70%)]" />
      <div className="hg-blob hg-drift-b top-[38%] -right-24 size-80 bg-[radial-gradient(circle,#f2c58b_0%,rgba(242,197,139,0)_70%)]" />
      <div className="hg-blob hg-drift-a bottom-10 left-4 size-64 bg-[radial-gradient(circle,#8fb07a_0%,rgba(143,176,122,0)_70%)] [animation-delay:-6s]" />
      <div className="hg-blob hg-drift-b -bottom-16 -right-10 size-72 bg-[radial-gradient(circle,#c9d99a_0%,rgba(201,217,154,0)_70%)] [animation-delay:-9s]" />
    </div>
  );
}
