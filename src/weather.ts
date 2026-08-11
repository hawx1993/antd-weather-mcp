import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const NWS_API_BASE = 'https://api.weather.gov';
const USER_AGENT = 'mcp-weather-demo/1.0';

type AlertFeature = {
  properties: {
    event?: string;
    areaDesc?: string;
    severity?: string;
    description?: string;
    instruction?: string;
  };
};

type ForecastPeriod = {
  name: string;
  temperature: number;
  temperatureUnit: string;
  windSpeed: string;
  windDirection: string;
  detailedForecast: string;
};

async function nwsRequest<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/geo+json',
        'User-Agent': USER_AGENT,
      },
    });

    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function result(text: string) {
  return { content: [{ type: 'text' as const, text }] };
}

function formatAlert(feature: AlertFeature) {
  const props = feature.properties;
  return [
    `事件：${props.event ?? '未知'}`,
    `区域：${props.areaDesc ?? '未知'}`,
    `严重程度：${props.severity ?? '未知'}`,
    `描述：${props.description ?? '无'}`,
    `建议：${props.instruction ?? '无'}`,
  ].join('\n');
}

const server = new McpServer({ name: 'weather', version: '1.0.0' });

server.registerTool(
  'get_alerts',
  {
    description: '获取美国指定州当前生效的天气预警，例如 CA、NY。',
    inputSchema: {
      state: z.string().length(2).describe('两位美国州代码，例如 CA 或 NY'),
    },
  },
  async ({ state }) => {
    const data = await nwsRequest<{ features?: AlertFeature[] }>(
      `${NWS_API_BASE}/alerts/active/area/${state.toUpperCase()}`,
    );

    if (!data?.features) return result('无法获取天气预警。');
    if (data.features.length === 0) return result(`${state.toUpperCase()} 当前没有活动天气预警。`);
    return result(data.features.map(formatAlert).join('\n\n---\n\n'));
  },
);

server.registerTool(
  'get_forecast',
  {
    description: '根据经纬度获取未来天气预报。仅支持美国国家气象局覆盖的区域。',
    inputSchema: {
      latitude: z.number().min(-90).max(90).describe('纬度，例如 37.7749'),
      longitude: z.number().min(-180).max(180).describe('经度，例如 -122.4194'),
    },
  },
  async ({ latitude, longitude }) => {
    const points = await nwsRequest<{ properties?: { forecast?: string } }>(
      `${NWS_API_BASE}/points/${latitude},${longitude}`,
    );
    const forecastUrl = points?.properties?.forecast;
    if (!forecastUrl) return result('无法为该位置获取预报网格信息。');

    const forecast = await nwsRequest<{ properties?: { periods?: ForecastPeriod[] } }>(forecastUrl);
    const periods = forecast?.properties?.periods;
    if (!periods) return result('无法获取详细天气预报。');

    return result(periods.slice(0, 5).map((period) => [
      `${period.name}：`,
      `温度：${period.temperature}°${period.temperatureUnit}`,
      `风：${period.windSpeed} ${period.windDirection}`,
      `预报：${period.detailedForecast}`,
    ].join('\n')).join('\n\n---\n\n'));
  },
);

await server.connect(new StdioServerTransport());
