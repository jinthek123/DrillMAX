import logo from '../assets/hang2bot-logo.png'
import logoInk from '../assets/hang2bot-logo-ink.png'
import icon from '../assets/hang2bot-icon.png'

/** 행이봇 로고 (마크 + 글자). 글자 높이에 맞춰 문장 안에 들어간다. 라이트 모드에서는 짙은 글자판. */
export function Hang2botLogo() {
  return (
    <span className="hang2bot-logo" role="img" aria-label="행이봇">
      <img className="hang2bot-logo-on-dark" src={logo} alt="" />
      <img className="hang2bot-logo-on-light" src={logoInk} alt="" />
    </span>
  )
}

/** 행이봇 마크만 (탭 왼쪽 아이콘). */
export function Hang2botIcon() {
  return <img className="hang2bot-icon" src={icon} alt="" aria-hidden="true" />
}
