import type { Scene3D } from "../engine/types";
import { Anatomy } from "../three/scenes/Anatomy";
import { Brain, DaughterPhone, Plate, ProductFizz, Walk } from "../three/scenes/More";
import { PapaTable } from "../three/scenes/PapaTable";

/** Renders one 3D scene with no captions/overlays, for the pre-rendered clip library. */
export const Clip3D: React.FC<{ scene: Scene3D }> = ({ scene: s }) => {
  switch (s.kind) {
    case "papa-table":
      return <PapaTable spec={s} />;
    case "anatomy":
      return <Anatomy spec={s} />;
    case "brain":
      return <Brain spec={s} />;
    case "daughter-phone":
      return <DaughterPhone />;
    case "product-fizz":
      return <ProductFizz spec={s} hideProduct />;
    case "walk":
      return <Walk />;
    case "plate":
      return <Plate spec={s} />;
    default:
      return null;
  }
};
