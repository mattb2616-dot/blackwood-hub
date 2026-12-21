import { describe, expect, it } from 'vitest';
import { fromMetOffice, fromOpenMeteo, hoursFromMetOffice, hoursFromOpenMeteo, nextHours, tidyPostcode } from './weather.svelte';

describe('fromMetOffice', () => {
  const json = {
    features: [
      {
        properties: {
          timeSeries: [
            { time: '2026-12-16T00:00Z', daySignificantWeatherCode: 1 },
            {
              time: '2026-12-17T00:00Z',
              daySignificantWeatherCode: 12,
              dayMaxScreenTemperature: 8.6,
              nightMinScreenTemperature: 2.2,
              dayProbabilityOfPrecipitation: 60,
              nightProbabilityOfPrecipitation: 75,
              midday10MWindSpeed: 5,
              midnight10MWindSpeed: 3
            },
            { time: '2026-12-18T00:00Z', nightSignificantWeatherCode: 0, nightMinScreenTemperature: -1.4 }
          ]
        }
      }
    ]
  };
  it('drops yesterday and reads the day', () => {
    const days = fromMetOffice(json, '2026-12-17');
    expect(days.map((d) => d.date)).toEqual(['2026-12-17', '2026-12-18']);
    expect(days[0]).toEqual({ date: '2026-12-17', text: 'Light rain', icon: '🌧️', high: 9, low: 2, rain: 75, wind: 11 });
  });
  it('copes with missing day values', () => {
    const d = fromMetOffice(json, '2026-12-17')[1];
    expect(d.text).toBe('Clear');
    expect(d.low).toBe(-1);
    expect(d.rain).toBe(0);
  });
  it('copes with an empty answer', () => {
    expect(fromMetOffice({}, '2026-12-17')).toEqual([]);
  });
});

describe('fromOpenMeteo', () => {
  it('reads the daily arrays and turns km/h into mph', () => {
    const days = fromOpenMeteo(
      {
        daily: {
          time: ['2026-12-17', '2026-12-18'],
          weather_code: [61, 3],
          temperature_2m_max: [7.4, 6],
          temperature_2m_min: [1.6, 0],
          precipitation_probability_max: [80, 10],
          wind_speed_10m_max: [32, 16]
        }
      },
      '2026-12-17'
    );
    expect(days[0]).toEqual({ date: '2026-12-17', text: 'Light rain', icon: '🌧️', high: 7, low: 2, rain: 80, wind: 20 });
    expect(days[1].text).toBe('Overcast');
  });
});

describe('hourly forecast', () => {
  it('reads the Met Office hours, skipping any without a temperature', () => {
    const json = {
      features: [
        {
          properties: {
            timeSeries: [
              { time: '2026-12-17T15:00Z', significantWeatherCode: 12, screenTemperature: 8.6, probOfPrecipitation: 60 },
              { time: '2026-12-17T16:00Z', significantWeatherCode: 0 }
            ]
          }
        }
      ]
    };
    expect(hoursFromMetOffice(json)).toEqual([{ at: Date.UTC(2026, 11, 17, 15), text: 'Light rain', icon: '🌧️', temp: 9, rain: 60 }]);
    expect(hoursFromMetOffice({})).toEqual([]);
  });

  it('reads the Open-Meteo hours, with a moon at night and no made-up rain chance', () => {
    const hours = hoursFromOpenMeteo({
      hourly: {
        time: ['2026-12-17T15:00', '2026-12-17T22:00'],
        temperature_2m: [7.4, 1.2],
        weather_code: [0, 0],
        precipitation_probability: [5, null],
        is_day: [1, 0]
      }
    });
    expect(hours).toEqual([
      { at: Date.UTC(2026, 11, 17, 15), text: 'Sunny', icon: '☀️', temp: 7, rain: 5 },
      { at: Date.UTC(2026, 11, 17, 22), text: 'Clear', icon: '🌙', temp: 1, rain: undefined }
    ]);
  });

  it('picks this hour and the next six, past midnight too', () => {
    const hours = Array.from({ length: 48 }, (_, i) => ({ at: Date.UTC(2026, 11, 17, i), text: '', icon: '', temp: i }));
    expect(nextHours(hours, new Date('2026-12-17T21:45:00Z')).map((h) => h.temp)).toEqual([21, 22, 23, 24, 25, 26, 27]);
  });
});

describe('tidyPostcode', () => {
  it('formats full and half postcodes', () => {
    expect(tidyPostcode(' sw1a1aa ')).toBe('SW1A 1AA');
    expect(tidyPostcode('m1 1ae')).toBe('M1 1AE');
    expect(tidyPostcode('sw1a')).toBe('SW1A');
  });
});
