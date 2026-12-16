import { BRAND_TOKENS } from "../theme/tokens";
import type {
  CanvasViewport,
  WarehouseCoord,
  WarehouseGridData,
  WarehouseRobotStatus,
  SearchVisualizationOverlay,
} from "./warehouseTypes";
import { BASE_CELL_SIZE } from "./warehouseUtils";

export interface WarehouseRenderOptions {
  grid: WarehouseGridData;
  viewport: CanvasViewport;
  width: number;
  height: number;
  showGrid: boolean;
  selectedCell: WarehouseCoord | null;
  hoveredCell: WarehouseCoord | null;
  paths?: Array<{ robotId: string; points: WarehouseCoord[]; color: string }>;
  searchOverlay?: SearchVisualizationOverlay | null;
}

const ROBOT_STATUS_COLOR: Record<WarehouseRobotStatus, string> = {
  AVAILABLE: BRAND_TOKENS.cyan,
  BUSY: BRAND_TOKENS.orange,
  CHARGING: BRAND_TOKENS.success,
  OFFLINE: BRAND_TOKENS.secondaryText,
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderWarehouseCanvas(
  ctx: CanvasRenderingContext2D,
  options: WarehouseRenderOptions,
): void {
  const {
    grid,
    viewport,
    width,
    height,
    showGrid,
    selectedCell,
    hoveredCell,
    paths = [],
    searchOverlay = null,
  } = options;

  const cellPx = BASE_CELL_SIZE * viewport.zoom;
  const worldWidth = grid.cols * cellPx;
  const worldHeight = grid.rows * cellPx;
  const originX = viewport.panX;
  const originY = viewport.panY;

  // 1. Canvas backdrop (light gray surface)
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = BRAND_TOKENS.lightGraySurface;
  ctx.fillRect(0, 0, width, height);

  // 2. Warehouse floor surface (crisp white)
  ctx.save();
  ctx.shadowColor = "rgba(37, 55, 70, 0.06)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = BRAND_TOKENS.white;
  ctx.fillRect(originX, originY, worldWidth, worldHeight);
  ctx.restore();

  // 3. Draw grid cells (shelves, obstacles, pickup, dropoff)
  const pickupLookup = new Map(
    grid.pickupPoints.map((p) => [`${p.row}:${p.col}`, p]),
  );
  const dropoffLookup = new Map(
    grid.dropoffPoints.map((d) => [`${d.row}:${d.col}`, d]),
  );
  const robotLookup = new Map(
    grid.robots.map((r) => [`${r.row}:${r.col}`, r]),
  );

  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const cellType = grid.cells[row][col];
      const x = originX + col * cellPx;
      const y = originY + row * cellPx;

      // Skip elements completely outside visible canvas bounds
      if (
        x + cellPx < 0 ||
        y + cellPx < 0 ||
        x > width ||
        y > height
      ) {
        continue;
      }

      const inset = Math.max(2, cellPx * 0.09);

      if (cellType === "SHELF") {
        // Distinct rectangular storage rack block
        drawRoundedRect(
          ctx,
          x + inset,
          y + inset,
          cellPx - inset * 2,
          cellPx - inset * 2,
          Math.max(3, cellPx * 0.12),
        );
        ctx.fillStyle = "#E8EEF2";
        ctx.fill();
        ctx.strokeStyle = "#94A3B8";
        ctx.lineWidth = Math.max(1, viewport.zoom);
        ctx.stroke();

        // Internal rack divider lines for unmistakable shelf silhouette
        if (cellPx >= 24) {
          ctx.beginPath();
          ctx.strokeStyle = "#CBD5E1";
          ctx.lineWidth = 1;
          const midY = y + cellPx * 0.5;
          ctx.moveTo(x + inset * 1.8, midY);
          ctx.lineTo(x + cellPx - inset * 1.8, midY);
          ctx.stroke();
        }
      } else if (cellType === "OBSTACLE") {
        // Distinct hazard/pillar obstacle cell with cross-hatch & X mark
        drawRoundedRect(
          ctx,
          x + inset,
          y + inset,
          cellPx - inset * 2,
          cellPx - inset * 2,
          Math.max(3, cellPx * 0.12),
        );
        ctx.fillStyle = "#DFE6EC";
        ctx.fill();
        ctx.strokeStyle = BRAND_TOKENS.secondaryText;
        ctx.lineWidth = Math.max(1, viewport.zoom);
        ctx.stroke();

        const xPad = cellPx * 0.3;
        ctx.beginPath();
        ctx.strokeStyle = BRAND_TOKENS.secondaryText;
        ctx.lineWidth = Math.max(1.25, 1.5 * viewport.zoom);
        ctx.moveTo(x + xPad, y + xPad);
        ctx.lineTo(x + cellPx - xPad, y + cellPx - xPad);
        ctx.moveTo(x + cellPx - xPad, y + xPad);
        ctx.lineTo(x + xPad, y + cellPx - xPad);
        ctx.stroke();
      } else if (cellType === "PICKUP") {
        const station = pickupLookup.get(`${row}:${col}`);
        drawRoundedRect(
          ctx,
          x + inset,
          y + inset,
          cellPx - inset * 2,
          cellPx - inset * 2,
          Math.max(4, cellPx * 0.16),
        );
        ctx.fillStyle = BRAND_TOKENS.softOrange;
        ctx.fill();
        ctx.strokeStyle = BRAND_TOKENS.orange;
        ctx.lineWidth = Math.max(1.5, 1.5 * viewport.zoom);
        ctx.stroke();

        if (cellPx >= 24 && station) {
          ctx.fillStyle = "#B85200";
          ctx.font = `700 ${Math.max(9, Math.round(cellPx * 0.26))}px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(station.id, x + cellPx / 2, y + cellPx / 2);
        }
      } else if (cellType === "DROPOFF") {
        const station = dropoffLookup.get(`${row}:${col}`);
        drawRoundedRect(
          ctx,
          x + inset,
          y + inset,
          cellPx - inset * 2,
          cellPx - inset * 2,
          Math.max(4, cellPx * 0.16),
        );
        ctx.fillStyle = BRAND_TOKENS.softCyan;
        ctx.fill();
        ctx.strokeStyle = BRAND_TOKENS.cyan;
        ctx.lineWidth = Math.max(1.5, 1.5 * viewport.zoom);
        ctx.stroke();

        if (cellPx >= 24 && station) {
          ctx.fillStyle = "#167C8B";
          ctx.font = `700 ${Math.max(9, Math.round(cellPx * 0.26))}px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(station.id, x + cellPx / 2, y + cellPx / 2);
        }
      }

      if (grid.reservedCells?.some((point) => point.row === row && point.col === col)) {
        ctx.fillStyle = "rgba(250, 204, 21, 0.28)";
        ctx.fillRect(x + inset, y + inset, cellPx - inset * 2, cellPx - inset * 2);
        ctx.strokeStyle = "rgba(202, 138, 4, 0.9)";
        ctx.lineWidth = Math.max(1, viewport.zoom);
        ctx.strokeRect(x + inset, y + inset, cellPx - inset * 2, cellPx - inset * 2);
      }

      // Draw the robot at its current grid position
      const robot = robotLookup.get(`${row}:${col}`);
      if (robot) {
        const cx = x + cellPx / 2;
        const cy = y + cellPx / 2;
        const radius = Math.max(7, cellPx * 0.36);
        const blocked = robot.motionState === "Waiting" || robot.motionState === "Blocked";
        const delivered = robot.motionState === "Delivering" || (robot.deliveredCount ?? 0) > 0;
        const statusColor = blocked
          ? "#DC2626"
          : delivered
            ? BRAND_TOKENS.success
            : robot.status === "OFFLINE"
              ? ROBOT_STATUS_COLOR.OFFLINE
              : BRAND_TOKENS.cyan;

        // Outer soft status halo
        ctx.beginPath();
        ctx.arc(cx, cy, radius + Math.max(2, cellPx * 0.05), 0, Math.PI * 2);
        ctx.fillStyle =
          blocked
            ? "#FEE2E2"
            : robot.status === "BUSY"
              ? BRAND_TOKENS.softOrange
              : robot.status === "AVAILABLE"
                ? BRAND_TOKENS.softCyan
                : "#E9F7F1";
        ctx.fill();

        // Robot chassis circle
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = statusColor;
        ctx.fill();
        ctx.strokeStyle = BRAND_TOKENS.white;
        ctx.lineWidth = Math.max(1.5, 2 * viewport.zoom);
        ctx.stroke();

        // Robot ID label
        if (cellPx >= 24) {
          ctx.fillStyle = BRAND_TOKENS.white;
          ctx.font = `700 ${Math.max(8, Math.round(cellPx * 0.23))}px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(robot.id, cx, cy);
        }
      }
    }
  }

  // 4. Grid lines
  if (showGrid) {
    ctx.beginPath();
    ctx.strokeStyle = BRAND_TOKENS.border;
    ctx.lineWidth = 1;

    for (let col = 0; col <= grid.cols; col += 1) {
      const x = Math.round(originX + col * cellPx) + 0.5;
      ctx.moveTo(x, originY);
      ctx.lineTo(x, originY + worldHeight);
    }

    for (let row = 0; row <= grid.rows; row += 1) {
      const y = Math.round(originY + row * cellPx) + 0.5;
      ctx.moveTo(originX, y);
      ctx.lineTo(originX + worldWidth, y);
    }

    ctx.stroke();
  }

  // Planned routes sit above the floor and below cell interaction highlights.
  paths.forEach((path) => {
    if (path.points.length < 2) return;
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([Math.max(4, cellPx * 0.14), Math.max(3, cellPx * 0.12)]);
    ctx.lineWidth = Math.max(2, cellPx * 0.07);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = path.color;
    path.points.forEach((point, index) => {
      const x = originX + point.col * cellPx + cellPx / 2;
      const y = originY + point.row * cellPx + cellPx / 2;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  });

  if (searchOverlay) {
    const cellKey = (point: WarehouseCoord) => `${point.row}:${point.col}`;
    const visited = new Set(searchOverlay.visited.map(cellKey));
    const expanded = new Set(searchOverlay.expanded.map(cellKey));
    const startKey = cellKey(searchOverlay.start);
    const goalKey = cellKey(searchOverlay.goal);
    const inset = Math.max(3, cellPx * 0.12);

    for (const pointKey of visited) {
      const [row, col] = pointKey.split(":").map(Number);
      if (pointKey === startKey || pointKey === goalKey) continue;
      const x = originX + col * cellPx;
      const y = originY + row * cellPx;
      ctx.fillStyle = expanded.has(pointKey)
        ? "rgba(255, 133, 27, 0.28)"
        : "rgba(56, 198, 216, 0.30)";
      ctx.fillRect(x + inset, y + inset, cellPx - inset * 2, cellPx - inset * 2);
    }

    if (searchOverlay.showPath && searchOverlay.path.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.lineWidth = Math.max(4, cellPx * 0.18);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(56, 198, 216, 0.95)";
      searchOverlay.path.forEach((point, index) => {
        const x = originX + point.col * cellPx + cellPx / 2;
        const y = originY + point.row * cellPx + cellPx / 2;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    const drawEndpoint = (point: WarehouseCoord, color: string, label: string) => {
      const x = originX + point.col * cellPx;
      const y = originY + point.row * cellPx;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, viewport.zoom * 2);
      ctx.strokeRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
      if (cellPx >= 20) {
        ctx.fillStyle = color;
        ctx.font = `800 ${Math.max(9, Math.round(cellPx * 0.28))}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x + cellPx / 2, y + cellPx / 2);
      }
    };

    drawEndpoint(searchOverlay.start, "#22A06B", "S");
    drawEndpoint(searchOverlay.goal, BRAND_TOKENS.orange, "G");
  }

  // Outer perimeter border
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(originX, originY, worldWidth, worldHeight);

  // Subtle coordinate indices around the border when legible
  if (cellPx >= 26) {
    ctx.fillStyle = BRAND_TOKENS.mutedText;
    ctx.font = "600 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    for (let col = 0; col < grid.cols; col += 1) {
      ctx.fillText(
        String(col),
        originX + col * cellPx + cellPx / 2,
        originY - 5,
      );
    }

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let row = 0; row < grid.rows; row += 1) {
      ctx.fillText(
        String(row),
        originX - 6,
        originY + row * cellPx + cellPx / 2,
      );
    }
  }

  // 5. Hovered cell highlight
  if (hoveredCell) {
    const hx = originX + hoveredCell.col * cellPx;
    const hy = originY + hoveredCell.row * cellPx;
    ctx.fillStyle = "rgba(56, 198, 216, 0.12)";
    ctx.fillRect(hx, hy, cellPx, cellPx);
    ctx.strokeStyle = BRAND_TOKENS.cyan;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(hx + 1, hy + 1, cellPx - 2, cellPx - 2);
  }

  // 6. Selected cell highlight
  if (selectedCell) {
    const sx = originX + selectedCell.col * cellPx;
    const sy = originY + selectedCell.row * cellPx;
    ctx.strokeStyle = BRAND_TOKENS.orange;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(sx + 1.5, sy + 1.5, cellPx - 3, cellPx - 3);
  }
}
