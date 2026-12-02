// Keep the stable offline entry point, but load the owner as a normal ES module.
// Cabinet presentation is selected by the owner; no fetched source is transformed.
export function loadCabinetWorkbench(){
  return import('./src/app.js');
}
