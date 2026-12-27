/**
 * A view's width as it is committed, or 0 where it has no DOM API to ask. The
 * layout's own rather than a bounding box, so a panel that opens from a smaller
 * scale changes nothing. It is a whole number, where a layout event says the
 * width exactly.
 */
function widthOf(view: null | object): number {
  return view !== null &&
    'offsetWidth' in view &&
    typeof view.offsetWidth === 'number'
    ? view.offsetWidth
    : 0
}

export { widthOf }
