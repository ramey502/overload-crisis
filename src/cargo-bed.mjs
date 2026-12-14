// The hauling game and stack game use identical supports in their own coordinate systems.
export function createCargoBed(Bodies, vehicle, cargoBed, deckY) {
  const deck = Bodies.rectangle(180, deckY + 8, vehicle.deckWidth, 16, {
    isStatic: true,
    friction: 0.85,
    frictionStatic: 1.2,
    label: 'deck',
  });
  const supports = [deck];
  const rail = (x, width, height, label = 'rail') =>
    Bodies.rectangle(x, deckY - height / 2, width, height, {
      isStatic: true,
      friction: 0.85,
      frictionStatic: 1.2,
      label,
    });
  if (cargoBed?.type === 'recess') {
    const sideWidth = (vehicle.deckWidth - cargoBed.opening) / 2;
    for (const side of [-1, 1])
      supports.push(
        rail(
          180 + (side * (cargoBed.opening + sideWidth)) / 2,
          sideWidth,
          cargoBed.height,
          'bed-platform',
        ),
      );
  }
  if (vehicle.railHeight) {
    const width = cargoBed?.type === 'bin' ? cargoBed.width : vehicle.railWidth;
    const heights =
      cargoBed?.type === 'bin' ? cargoBed.heights : [vehicle.railHeight, vehicle.railHeight];
    heights.forEach((height, i) =>
      supports.push(rail(180 + ((i ? 1 : -1) * (vehicle.deckWidth - width)) / 2, width, height)),
    );
  }
  const divider =
    cargoBed?.type === 'divider'
      ? rail(cargoBed.start, cargoBed.width, cargoBed.height, 'divider')
      : null;
  if (divider) supports.push(divider);
  return { deck, supports, divider };
}
