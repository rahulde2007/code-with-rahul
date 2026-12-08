import { useParams, Link } from 'react-router-dom';
import { projects } from '../constants/projects';
import { projectDetails } from '../constants/projectDetails';
import ScrollReveal from '../components/ui/ScrollReveal';

const h2Class =
  'text-2xl md:text-3xl font-bold font-bricolage text-foreground mb-6 border-b border-border pb-3 mt-12';
const h3Class =
  'text-xl font-bold font-bricolage text-foreground mt-8 mb-4';
const pClass =
  'text-muted-foreground leading-relaxed text-[1rem] font-hanken mb-4';
const ulClass =
  'list-disc list-outside ml-5 space-y-3 mb-12 marker:text-muted-foreground [&>li::before]:hidden';
const liClass =
  'text-muted-foreground leading-relaxed text-[1rem] font-hanken';
const strongClass = 'text-foreground font-medium';

const ProjectDetail = () => {
  const { slug } = useParams<{ slug: string }>();
  const project = projects.find((item) => item.slug === slug);
  const content = slug ? projectDetails[slug] : undefined;

  if (!project) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">Project not found</h2>
          <Link
            to="/projects"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            Return to Projects
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pt-20 md:pt-28 pb-16">
      <div className="max-w-[690px] mx-auto w-full px-6">
        <ScrollReveal>
          <Link
            to="/projects"
            className="inline-block text-muted-foreground hover:text-foreground transition-colors text-sm md:text-base font-hanken mb-8"
          >
            Back to projects
          </Link>
        </ScrollReveal>

        <ScrollReveal delay={0.1}>
          <div className="flex flex-col md:flex-row md:justify-between md:items-baseline gap-2 md:gap-4 mb-4">
            <h1 className="text-4xl md:text-4xl font-bold font-bricolage text-foreground tracking-tight">
              {project.title.split(' - ')[0]}
            </h1>
            {project.date && (
              <span className="text-muted-foreground text-sm md:text-base font-hanken">
                {project.date}
              </span>
            )}
          </div>

          {(project.demo || project.github) && (
            <div className="flex items-center gap-4 mb-10">
              {project.demo && (
                <a
                  href={project.demo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground transition-colors text-sm font-hanken"
                >
                  Live
                </a>
              )}
              {project.github && (
                <a
                  href={project.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground transition-colors text-sm font-hanken"
                >
                  Github
                </a>
              )}
            </div>
          )}
        </ScrollReveal>

        <ScrollReveal delay={0.25}>
          {content ? (
            <div className="mdx-content-container max-w-none">
              {content.overview.map((paragraph) => (
                <p key={paragraph} className={pClass}>
                  {paragraph}
                </p>
              ))}

              {project.image && (
                <div className="mb-12 p-1.5 md:p-2.5 rounded-2xl bg-card border border-border backdrop-blur-md shadow-2xl mt-8">
                  <div className="rounded-xl overflow-hidden border border-border relative bg-muted/40">
                    <img
                      src={project.image}
                      alt={project.title}
                      className="w-full h-auto object-cover opacity-90 hover:opacity-100 transition-opacity"
                      fetchPriority="high"
                      loading="eager"
                      decoding="async"
                    />
                  </div>
                </div>
              )}

              <h2 className={h2Class}>Key Features</h2>
              <ul className={ulClass}>
                {content.features.map((feature) => (
                  <li key={feature.title} className={liClass}>
                    <strong className={strongClass}>{feature.title}:</strong>{' '}
                    {feature.description}
                  </li>
                ))}
              </ul>

              <h2 className={h2Class}>How It Works</h2>
              <ul className={ulClass}>
                {content.workflow.map((step) => (
                  <li key={step} className={liClass}>
                    {step}
                  </li>
                ))}
              </ul>

              <h2 className={h2Class}>Tech Stack</h2>
              <ul className={ulClass}>
                {content.technologies.map((tech) => (
                  <li key={tech.name} className={liClass}>
                    <strong className={strongClass}>{tech.name}:</strong>{' '}
                    {tech.role}
                  </li>
                ))}
              </ul>

              <h2 className={h2Class}>Implementation</h2>
              <ul className={ulClass}>
                {content.implementation.map((item) => (
                  <li key={item} className={liClass}>
                    {item}
                  </li>
                ))}
              </ul>

              {content.challenges && content.challenges.length > 0 && (
                <>
                  <h3 className={h3Class}>Challenges &amp; Solutions</h3>
                  <ul className={ulClass}>
                    {content.challenges.map(({ challenge, solution }) => (
                      <li key={challenge} className={liClass}>
                        <strong className={strongClass}>{challenge}</strong>{' '}
                        {solution}
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <h2 className={h2Class}>Use Cases</h2>
              <ul className={ulClass}>
                {content.useCases.map((useCase) => (
                  <li key={useCase} className={liClass}>
                    {useCase}
                  </li>
                ))}
              </ul>

              <h2 className={h2Class}>Reflections</h2>
              <ul className={ulClass}>
                {content.learning.map((item) => (
                  <li key={item} className={liClass}>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="mdx-content-container max-w-none">
              <p className={pClass}>{project.description}</p>
            </div>
          )}
        </ScrollReveal>
      </div>
    </div>
  );
};

export default ProjectDetail;
