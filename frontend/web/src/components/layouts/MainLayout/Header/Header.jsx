import { useEffect, useRef } from 'react';
import './Header.css';
import { useLocation } from 'react-router-dom';
import useLayout from '../../../../hooks/useLayout';
import HeaderLeft from './HeaderLeft';
import HeaderRight from './HeaderRight';

function Header() {
  const { isHeaderRightVisible, showHeaderRight } = useLayout();
  const location = useLocation();
  const isSettings = location.pathname === '/settings';
  const prevPathRef = useRef(location.pathname);

  // Khi điều hướng rời khỏi /settings sang bất kỳ trang nội dung nào khác,
  // tự động khôi phục hiển thị HeaderRight để gắn lại MoreButton và menu chuột phải
  useEffect(() => {
    if (prevPathRef.current === '/settings' && location.pathname !== '/settings') {
      showHeaderRight();
    }
    prevPathRef.current = location.pathname;
  }, [location.pathname, showHeaderRight]);

  return (
    <header className="main-header">
      <HeaderLeft />
      {!isSettings && isHeaderRightVisible && <HeaderRight />}
    </header>
  );
}

export default Header;
