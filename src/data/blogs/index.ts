

export const chromeKeyboardShortcuts = {
  title: '10 Chrome Keyboard Shortcuts to Boost Your Productivity',
  description: 'Discover the most useful Chrome keyboard shortcuts to browse faster, save time, and increase your daily productivity.',
  date: 'October 9, 2026',
  author: 'Rahul De',
  category: 'Productivity',
  readTime: '15 min read',
  
  image: '/blog/chrome_shortcuts.png',
  tags: [
    'Chrome',
    'Productivity',
    'Keyboard Shortcuts',
    'Time Management',
    'Browsing Tips',
  ],
};


export const essentialLinuxCommands = {
  title:
    'Essential Linux Commands: A Comprehensive Guide (50 Commands with Examples)',
  description: 'Learn the most essential Linux commands every beginner and intermediate user must know. This comprehensive guide explains each command in simple terms.',
  date: 'October 19, 2026',
  author: 'Rahul De',
  category: 'Linux',
  readTime: '10 min read',
  
  image: '/blog/Linux_Commands.webp',
  tags: [
    'Linux',
    'Commands',
    'CLI',
    'System Administration',
    'Terminal Guide',
  ],
};


export const essentialToolsForNextJsAndReact = {
  title: 'Essential Tools & Components for Your Next.js/React Projects',
  description: 'A curated list of the best UI libraries, icons, animation tools, and utilities to supercharge your Next.js and React development workflow.',
  date: 'September 19, 2026',
  author: 'Rahul De',
  category: 'Resources',
  readTime: '15 min read',
  
  image: '/blog/Components.webp',
  tags: ['Resources', 'React', 'Next.js', 'UI/UX', 'Tools'],
};



export const howNextAuthWorks = {
  title: 'How NextAuth.js Works',
  description: 'NextAuth.js is a complete open-source authentication solution for Next.js applications. It handles authentication, authorization, and session management',
  date: 'September 29, 2026',
  author: 'Rahul De',
  category: 'Web Development',
  readTime: '10 min read',
  image: '/blog/NextAuth.js.webp',
  tags: ['Next.js', 'NextAuth.js', 'Authentication', 'React', 'Security'],
  
};


export const howToWorkWithMcpServer = {
  title: 'How to Work MCP Server',
  description: 'A deep dive into the MCP Server, how it connects AI models with external tools, and build your own MCP server.',
  date: 'August 20, 2026',
  author: 'Rahul De',
  category: 'Development',
  readTime: '12 min read',
  image: '/blog/mcp.png',
  tags: ['MCP', 'AI', 'Architecture', 'Backend'],
  
};


export const openweatherApiGuide = {
  title:
    'The Ultimate Guide to OpenWeather API: From Zero to Production in 2025',
  description: 'Master OpenWeather API with production-ready patterns, advanced integrations, and enterprise-grade implementations.',
  date: 'October 29, 2026',
  author: 'Rahul De',
  category: 'API',
  readTime: '15 min read',
  image: '/blog/OpenWeather.png',
  tags: [
    'OpenWeather',
    'API',
    'Web Development',
    'Weather App',
    'JavaScript',
    'Beginner Guide',
  ],
};


export const ragAiChatbot = {
    title: 'Rag Base Chatbot Using Local Data',
    description: 'Learn how to build a personalized AI chatbot that answers questions from your own data using RAG, LangChain, and local LLMs.',
    date: 'September 9, 2026',
    author: 'Rahul De',
    category: 'AI & Machine Learning',
    readTime: '12 min read',
    image: '/blog/Rag.webp',
    tags: ['RAG', 'AI', 'LangChain', 'Python', 'LLM', 'Ollama', 'Vector Database'],
    
};


export const theUnspokenRealityOfTier3Colleges = {
  title: "Average College Student life",
  description: "An honest, perspective on the challenges, misconceptions, and realities faced by students in Tier 3 engineering colleges, and how to build a successful career anyway.",
  date: 'August 30, 2026',
  author: 'Rahul De',
  category: 'College Life',
  readTime: '6 min read',
  image: '/blog/Students.webp',
  tags: [
    'College Life',
    'Career Advice',
    'Student Perspective',
    'Engineering',
    'Mindset',
    'Self Improvement',
  ],
  
};


export type BlogPost = {
  title: string;
  description: string;
  date: string;
  author: string;
  category: string;
  readTime: string;
  image: string;
  tags: string[];
};

export const practicalUiRulesForBetterInterfaces = {
  title: 'Practical UI Rules for Better Interfaces',
  description: 'Small design decisions that make websites clearer, more accessible, and easier to use.',
  date: 'August 10, 2026',
  author: 'Rahul De',
  category: 'UI/UX',
  readTime: '10 min read',
  image: '/blog/Better_Interfaces.webp',
  tags: ['UI', 'UX', 'Design', 'Web Development', 'Frontend', 'CSS'],
};

export const blogPostsData: Record<string, BlogPost> = {
  'practical-ui-rules-for-better-interfaces': practicalUiRulesForBetterInterfaces,
  'how-to-work-with-mcp-server': howToWorkWithMcpServer,
  'the-unspoken-reality-of-tier-3-colleges': theUnspokenRealityOfTier3Colleges,
  'rag-ai-chatbot': ragAiChatbot,
  'essential-tools-for-nextjs-and-react': essentialToolsForNextJsAndReact,
  'how-nextauth-works': howNextAuthWorks,
  'chrome-keyboard-shortcuts': chromeKeyboardShortcuts,
  'essential-linux-commands': essentialLinuxCommands,
  'openweather-api-guide': openweatherApiGuide,
};

export type BlogPostKey = keyof typeof blogPostsData;
