import { dropTimes } from './rail-motion';

test('the first tag drops at once, lands, turns, and shows its name last', () => {
  expect(dropTimes(0)).toEqual({ start: 0, lands: 410, turn: 480, name: 900, end: 1130 });
});

test('each one after it starts 230 ms later', () => {
  expect(dropTimes(2)).toEqual({ start: 460, lands: 870, turn: 940, name: 1360, end: 1590 });
});

test('from the sixth on they come down together, so a long rail isn’t a long wait', () => {
  expect(dropTimes(6)).toEqual(dropTimes(5));
  expect(dropTimes(20)).toEqual(dropTimes(5));
});
