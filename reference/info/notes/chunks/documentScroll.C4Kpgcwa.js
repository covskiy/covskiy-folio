const o = new Set();
function n(e) {
  return (
    o.add(e),
    () => {
      o.delete(e);
    }
  );
}
function t() {
  for (const e of o) e();
}
export { t as e, n as o };
