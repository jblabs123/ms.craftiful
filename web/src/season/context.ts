import { createContext } from 'react';
import type { SeasonId } from './themes';

/** The theme the buyer pages are showing. Set by BuyerLayout. */
export const SeasonContext = createContext<SeasonId>('original');
