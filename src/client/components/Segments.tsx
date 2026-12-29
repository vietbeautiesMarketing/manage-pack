export function Segments<T extends string>(props: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="segments" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o} type="button" aria-pressed={o === props.value} onClick={() => props.onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}
