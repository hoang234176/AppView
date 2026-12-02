import './Loading.css';
import SpinnerIcon from '../../../assets/icons/SpinnerIcon';

function Loading({ text = 'Loading...', size = 'md', className = '' }) {
  return (
    <div className={`common-loading common-loading--${size} ${className}`} role="status" aria-live="polite">
      <SpinnerIcon className="common-loading__spinner" />
      {text && <span className="common-loading__text">{text}</span>}
    </div>
  );
}

export default Loading;
