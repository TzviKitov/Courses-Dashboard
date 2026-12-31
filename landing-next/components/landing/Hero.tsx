import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { tr, type Lang } from "@/lib/i18n";
import { focusStyle, type ImageFocus } from "@/lib/landing/focus";

interface HeroProps {
  title: string;
  description: string;
  backgroundUrl?: string;
  lang?: Lang;
  focus?: ImageFocus;
}

export function Hero({ title, description, backgroundUrl, lang = "he", focus }: HeroProps) {
  return (
    <section className="relative h-[48vh] min-h-[360px] max-h-[640px] overflow-hidden">
      {/* Background image or gradient fallback */}
      {backgroundUrl ? (
        <OptimizedImage
          src={backgroundUrl}
          alt={tr(lang, "landing.heroAlt", { title })}
          fill
          priority
          sizes="100vw"
          className="object-cover"
          style={focusStyle(focus)}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-gray-700 to-gray-900" />
      )}

      {/* Dark overlay */}
      <div className="hero-overlay absolute inset-0" />

      {/* Content */}
      <div className="av-hero-copy relative z-10 h-full flex flex-col items-center justify-center text-center px-4">
        <h1 className="text-[2rem] md:text-5xl font-bold text-white mb-4 max-w-4xl leading-[1.2] text-balance [text-shadow:0_2px_18px_rgb(0_0_0/0.35)]">
          {title}
        </h1>
        <p className="text-base md:text-xl leading-relaxed text-white/90 max-w-2xl text-pretty [text-shadow:0_1px_10px_rgb(0_0_0/0.3)]">
          {description}
        </p>
      </div>
    </section>
  );
}
