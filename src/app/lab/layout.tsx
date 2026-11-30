// Lab pages are pixel-inspection tools (byte-identical comparisons, alpha /
// distance debug views): switch the animated page grain off while one is open.
export default function LabLayout({ children }: LayoutProps<"/lab">) {
  return (
    <>
      <style>{"[data-page-grain]{display:none}"}</style>
      {children}
    </>
  );
}
