import './DownloadButton.css';
import DownloadIcon from '../../../../assets/icons/DownloadIcon';

function DownloadButton() {
  const handleClick = () => {
    window.open('/downloads', '_blank');
  };

  return (
    <button
      type="button"
      className="header-download-btn"
      onClick={handleClick}
      aria-label="Downloads"
      title="Open Downloads in new tab"
    >
      <DownloadIcon />
    </button>
  );
}

export default DownloadButton;
