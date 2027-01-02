export function createLoadOnce(load) {
  let loading = null;
  return {
    start: () => (loading ??= load()),
    repeat: () => loading && (loading = load()),
  };
}
