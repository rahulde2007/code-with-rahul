import { Link } from 'react-router-dom';
import {
  GithubIcon,
  LinkedinIcon,
  XIcon,
  InstagramIcon,
  ThreadsIcon,
} from '../icons/SocialIcons';
import { useVisitorCount } from '../../hooks/useVisitorCount';
import { playSound } from '../../lib/utils';

// Helper to get ordinal suffix (st, nd, rd, th)
export const getOrdinalSuffix = (n: number): string => {
  const abs = Math.abs(n);
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return 'th';
  }
  switch (abs % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
};

// Helper to format number into English ordinal (e.g. 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st...)
export const getOrdinal = (n: number): string => {
  return `${n.toLocaleString()}${getOrdinalSuffix(n)}`;
};

const navigateLinks = [
  { name: 'Home', href: '/' },
  { name: 'Work', href: '/experience' },
  { name: 'Blog', href: '/blog' },
  { name: 'Resume', href: '/resume' },
  { name: 'Projects', href: '/projects' },
  { name: 'Gears', href: '/gears' },
  { name: 'Setup', href: '/extensions' },
  { name: 'Gallery', href: '/photos' },
  { name: 'Achievements', href: '/certificates' },
  { name: 'Contact', href: '/contact' },
  { name: 'RSS Feed', href: '/feed.xml' },
];

const socialLinks = [
  {
    label: 'X (Twitter)',
    href: 'https://x.com/rahulde_937',
    icon: <XIcon size="18" className="fill-muted-foreground group-hover:fill-foreground transition-colors duration-300" />,
  },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/rahul-de-dev2026?utm_source=share_via&utm_content=profile&utm_medium=member_android',
    icon: <LinkedinIcon size="21" className="stroke-muted-foreground group-hover:stroke-foreground transition-colors duration-300" />,
  },
  {
    label: 'GitHub',
    href: 'https://github.com/rahulde2007/',
    icon: <GithubIcon size="18" className="stroke-muted-foreground group-hover:stroke-foreground transition-all duration-300" />,
  },
  {
    label: 'Instagram',
    href: 'https://www.instagram.com/rahulde_18/',
    icon: <InstagramIcon size="18" className="stroke-muted-foreground group-hover:stroke-foreground transition-all duration-300" />,
  },
  {
    label: 'Threads',
    href: 'https://www.threads.com/@rahulde_18?xmt=AQG0A4Y5DGEYa7zWj0sHiOUGOKcP7UNyr28EMBpL6i-J42o',
    icon: <ThreadsIcon size="18" className="fill-muted-foreground group-hover:fill-foreground transition-colors duration-300" />,
  },
  {
    label: 'Email',
    href: '/contact',
    icon: (
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-muted-foreground group-hover:stroke-foreground transition-colors duration-300"
      >
        <rect width="20" height="16" x="2" y="4" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      </svg>
    ),
  },
];

const Footer = () => {
  const { visitorCount } = useVisitorCount();

  const playClickSound = () => playSound('/Audio/link_sound.mp3', 0.1);

  return (
    <footer className="bg-background pt-20 pb-16 relative">
      {/* Top Gradient Line */}
      <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-border to-transparent"></div>

      <div className="max-w-[690px] mx-auto w-full px-6">
        <div className="flex flex-col md:flex-row justify-between items-start gap-12 mb-16">
          {/* Left: NAVIGATE */}
          <div className="flex flex-col gap-4">
            <span className="text-foreground text-xs font-bold uppercase tracking-wider font-outfit">
              Navigate
            </span>
            <div className="flex flex-wrap gap-x-6 gap-y-3 max-w-md font-outfit text-sm">
              {navigateLinks.map((link) =>
                link.href.endsWith('.xml') ? (
                  <a
                    key={link.name}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={playClickSound}
                    className="text-muted-foreground hover:text-foreground transition-colors duration-200"
                  >
                    {link.name}
                  </a>
                ) : (
                  <Link
                    key={link.name}
                    to={link.href}
                    onClick={playClickSound}
                    className="text-muted-foreground hover:text-foreground transition-colors duration-200"
                  >
                    {link.name}
                  </Link>
                ),
              )}
            </div>

            {/* Spotify Widget */}
            <a
              href="https://open.spotify.com/playlist/6jiB4RHp3nz0Rd4RXGj2pl?si=rP8oX_oAR4eteetwBUP0qA"
              target="_blank"
              rel="noopener noreferrer"
              onClick={playClickSound}
              className="flex items-center gap-2.5 mt-4 group w-fit"
            >
              <div className="relative w-6 h-6 flex items-center justify-center">
                <div className="absolute inset-0 bg-[#1DB954] rounded-full opacity-20 group-hover:opacity-30 transition-opacity"></div>
                <img
                  src="https://upload.wikimedia.org/wikipedia/commons/1/19/Spotify_logo_without_text.svg"
                  alt="Spotify"
                  className="w-5 h-5 relative z-10 group-hover:scale-110 transition-transform duration-500"
                />
              </div>
              <div className="flex items-center gap-1.5 text-sm font-medium font-outfit">
                <span className="text-foreground group-hover:text-[#1DB954] transition-colors">
                  My Ordinary Life
                </span>
                <span className="text-muted-foreground/60">—</span>
                <span className="text-muted-foreground group-hover:text-foreground transition-colors">
                  Everyday Feelings
                </span>
              </div>
            </a>
          </div>

          {/* Right: CONNECT */}
          <div className="flex flex-col gap-4 text-left shrink-0">
            <span className="text-foreground text-xs font-bold uppercase tracking-wider font-outfit">
              Connect
            </span>
            <div className="flex flex-wrap md:grid md:grid-cols-3 gap-2">
              {socialLinks.map((link) => {
                const className =
                  'group w-10 h-10 border border-border bg-card hover:bg-accent rounded-lg flex items-center justify-center transition-all duration-300';
                if (link.href.startsWith('/')) {
                  return (
                    <Link
                      key={link.label}
                      to={link.href}
                      aria-label={link.label}
                      title={link.label}
                      onClick={playClickSound}
                      className={className}
                    >
                      {link.icon}
                    </Link>
                  );
                }
                return (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={link.label}
                    title={link.label}
                    onClick={playClickSound}
                    className={className}
                  >
                    {link.icon}
                  </a>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-12 pt-8 relative flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
          <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-border to-transparent"></div>
          <p className="text-muted-foreground text-sm font-hanken">
            © 2026 Rahul De. All rights reserved.
          </p>
          {visitorCount !== null && visitorCount > 0 ? (
            <p className="text-muted-foreground text-sm font-hanken">
              You're the{' '}
              <span className="font-semibold text-foreground">
                {visitorCount.toLocaleString()}
                <sup className="text-[10px] ml-0.5 text-[#00DC82] font-semibold">
                  {getOrdinalSuffix(visitorCount)}
                </sup>
              </span>{' '}
              visitor to my website.
            </p>
          ) : (
            <p className="text-muted-foreground text-sm font-hanken">
              Welcome!
            </p>
          )}
        </div>
      </div>
    </footer>
  );
};

export default Footer;
