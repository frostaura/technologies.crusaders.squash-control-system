// See include/bridgelogic/CfgDrain.h.

#include "bridgelogic/CfgDrain.h"

namespace bridgelogic {

void CfgDrain::oweAll(uint8_t count) {
  const uint8_t n = count > kMegaCfgKeys ? kMegaCfgKeys : count;
  owed_ = n >= 32U ? UINT32_MAX : ((UINT32_C(1) << n) - 1U);
}

bool CfgDrain::next(uint8_t pending, uint8_t& index) const {
  if (owed_ == 0U || pending >= kCfgSlots) {
    return false;
  }
  for (uint8_t i = 0U; i < kMegaCfgKeys; ++i) {
    if ((owed_ & (UINT32_C(1) << i)) != 0U) {
      index = i;
      return true;
    }
  }
  return false;
}

void CfgDrain::sent(uint8_t index) {
  if (index < kMegaCfgKeys) {
    owed_ &= ~(UINT32_C(1) << index);
  }
}

} // namespace bridgelogic
