/** DearDay's own icons for the five main sections, drawn with the same pen. */
const draw = (d: string, dots?: string) => function Icon({ size = 24 }: { size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 28 28" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d={d} />{dots && <path d={dots} fill="currentColor" stroke="none" />}
    </svg>
  );
};
/** A cottage with smoke from the chimney. */
export const HomeIcon = draw('M3.500 14.500L14 5.500L24.500 14.300M6 12.700V23.500H22.200V12.500M11.500 23.300V17.200C11.500 14.600 16.700 14.600 16.700 17.200V23.300M19.500 9.700V6.500H21.800V11.700M20.600 4.300C20 3 22 2.800 21.400 1.500');
/** An open book with a ribbon. */
export const DiaryIcon = draw('M14 7.200C11 4.800 6.500 4.800 3 6.200V21.700C6.500 20.300 11 20.400 14 22.800C17 20.400 21.500 20.300 25 21.700V6.200C21.500 4.800 17 4.800 14 7.200ZM14 7.200V22.800M6 10.500C8 9.900 10 10 11.500 10.800M6 14C8 13.400 10 13.500 11.500 14.300M17 10.800V16.500L18.700 15.200L20.400 16V9.900');
/** A wall calendar with one day circled. */
export const CalendarIcon = draw('M4.500 7H23.500V23.500H4.500ZM4.500 11.800H23.500M9.500 4.200V8.500M18.500 4.200V8.500M8.500 15.500H8.600M8.500 19.500H8.600M13 19.500H13.100M19.800 17.500C19.800 20.600 15.200 20.600 15.200 17.500C15.200 14.500 19.800 14.500 19.800 17.500Z');
/** A painter's palette and brush. */
export const CreateIcon = draw('M13 5C7 5 3.500 9.500 3.500 14.300C3.500 19.500 7.500 23.500 12.500 23.500C15.700 23.500 15 20.800 14.200 19.500C13.200 17.700 14.800 16.500 16.600 16.700C19.600 17 22.300 15.600 21.500 12.200M15 13.200L23.300 3.200C24.300 2.300 25.700 3.700 24.800 4.700L17 14.200C16 15.300 13.800 15.700 13.500 15.400C13.200 15 14.100 14.200 15 13.200Z', 'M8.400 12.600a1.300 1.300 0 1 0 0.010 0ZM9.200 17.300a1.300 1.300 0 1 0 0.010 0ZM12 8.600a1.300 1.300 0 1 0 0.010 0Z');
/** A cameo in an oval frame. */
export const SpaceIcon = draw('M14 3C20 3 23.500 8 23.500 14S20 25 14 25S4.500 20 4.500 14S8 3 14 3ZM14 8.200C16.300 8.200 17.600 9.900 17.400 11.900C17.200 14.200 15.800 15.600 14 15.600S10.800 14.200 10.600 11.900C10.400 9.900 11.700 8.200 14 8.200ZM7.700 21.500C8.700 18.700 11 17.600 14 17.600S19.300 18.700 20.300 21.500');
