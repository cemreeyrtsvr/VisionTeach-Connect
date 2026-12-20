import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// findBy*/waitFor default to 1 s, too short for lazy routes when the machine is busy.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => { cleanup(); localStorage.clear(); });
