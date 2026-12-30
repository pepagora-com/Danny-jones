import Icon from './icons';
export default function Stars({ value, size = 16 }) {
  return (
    <span className="stars" role="img" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= Math.round(value) ? '' : 'off'}><Icon name="star" size={size} filled /></span>)}
    </span>
  );
}
