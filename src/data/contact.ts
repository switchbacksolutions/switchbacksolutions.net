const TRAKCOUNT_PAGE = /^\/(trail-counter|work\/trak-count)(\/|$)/;

export const contactHref = (pathname: string) => TRAKCOUNT_PAGE.test(pathname) ? '/contact?about=trakcount' : '/contact';
