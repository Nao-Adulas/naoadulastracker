export function FallingSnow() {
  return (
    <div className="snow-stage" aria-hidden="true">
      {Array.from({ length: 30 }).map((_, index) => (
        <span key={index} className="flake" />
      ))}
    </div>
  );
}
