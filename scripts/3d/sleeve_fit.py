"""Mobile sleeve patterns. Lengths use the rig units of the garment loft."""
from dataclasses import dataclass
from math import isfinite


@dataclass(frozen=True)
class KnitFit:
    # Taper narrows the elbow only. Shadow scales the baked contrast.
    taper: float = .215
    shadow: float = .08
    contact: float = .073
    relief: float = .7
    travel: float = 3.6
    bend_radius: float = 10
    # Applied in the bent pose, after smoothing the overall shape.
    fold_depth: float = 9.1
    fold_width: float = 4.8
    bias: float = -.64
    secondary: float = .64
    return_width: float = 1.1
    slip: float = 1.0
    normal_radius: float = 1.35

    def __post_init__(self):
        if not all(map(isfinite, vars(self).values())):
            raise ValueError('Knit settings must be finite')
        ratios = (self.shadow, self.slip, self.secondary, self.contact, self.relief)
        if not 0 <= self.taper < 1 or not all(0 <= value <= 1 for value in ratios):
            raise ValueError('Expected taper in [0, 1) and shadow, slip, secondary, contact and relief in [0, 1]')
        if min(self.bend_radius, self.fold_width, self.return_width, self.normal_radius) <= 0 or min(self.fold_depth, self.travel) < 0:
            raise ValueError('Expected positive radii and width, and non-negative fold depth and travel')


# A new long-sleeve outfit can override either entry independently. Both
# outfits use the same rig and the existing six glTF morph targets.
DAY = KnitFit()
NIGHT = KnitFit(fold_depth=9.6, bias=-.6, secondary=.72, return_width=1.3, contact=.093, relief=.88, travel=3.1)


def knit_fit(night):
    return NIGHT if night else DAY
