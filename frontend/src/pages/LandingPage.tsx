import { AboutSection } from "../components/landing/AboutSection";
import { FeaturesSection } from "../components/landing/FeaturesSection";
import { HeroSection } from "../components/landing/HeroSection";
import { WorkflowSection } from "../components/landing/WorkflowSection";

export function LandingPage() {
  return (
    <>
      <HeroSection />
      <FeaturesSection />
      <WorkflowSection />
      <AboutSection />
    </>
  );
}
