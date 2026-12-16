import type {
  SelectedCellDetails,
  WarehouseCellType,
  WarehouseEditorTool,
  WarehouseGridData,
  WarehouseRobot,
  WarehouseStation,
  WarehouseStats,
  WarehouseValidationResult,
} from "./warehouseTypes";

export const MIN_WAREHOUSE_ROWS = 6;
export const MAX_WAREHOUSE_ROWS = 30;
export const MIN_WAREHOUSE_COLS = 8;
export const MAX_WAREHOUSE_COLS = 36;

export const DEFAULT_WAREHOUSE_ROWS = 12;
export const DEFAULT_WAREHOUSE_COLS = 18;

export function isWalkableCell(cellType: WarehouseCellType): boolean {
  return cellType !== "SHELF" && cellType !== "OBSTACLE";
}

export function isWithinGrid(
  grid: Pick<WarehouseGridData, "rows" | "cols">,
  row: number,
  col: number,
): boolean {
  return row >= 0 && row < grid.rows && col >= 0 && col < grid.cols;
}

export function createEmptyWarehouse(
  rows = DEFAULT_WAREHOUSE_ROWS,
  cols = DEFAULT_WAREHOUSE_COLS,
): WarehouseGridData {
  const safeRows = Math.min(
    MAX_WAREHOUSE_ROWS,
    Math.max(MIN_WAREHOUSE_ROWS, Math.floor(rows)),
  );
  const safeCols = Math.min(
    MAX_WAREHOUSE_COLS,
    Math.max(MIN_WAREHOUSE_COLS, Math.floor(cols)),
  );

  const cells: WarehouseCellType[][] = Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols }, () => "EMPTY"),
  );

  return {
    rows: safeRows,
    cols: safeCols,
    cells,
    pickupPoints: [],
    dropoffPoints: [],
    robots: [],
  };
}

function formatSequentialId(prefix: string, existingIds: string[]): string {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  const maxNum = existingIds.reduce((max, id) => {
    const match = pattern.exec(id);
    if (!match) return max;
    const value = Number.parseInt(match[1], 10);
    return Number.isNaN(value) ? max : Math.max(max, value);
  }, 0);

  return `${prefix}-${String(maxNum + 1).padStart(2, "0")}`;
}

function cloneCells(cells: WarehouseCellType[][]): WarehouseCellType[][] {
  return cells.map((row) => [...row]);
}

export function createDefaultWarehouse(
  rows = DEFAULT_WAREHOUSE_ROWS,
  cols = DEFAULT_WAREHOUSE_COLS,
): WarehouseGridData {
  const grid = createEmptyWarehouse(rows, cols);
  const { rows: rCount, cols: cCount, cells } = grid;

  // Build connected shelf aisle groups leaving outer perimeter & horizontal cross-aisle open.
  const midRow = Math.floor(rCount / 2);
  const topShelfStart = 2;
  const topShelfEnd = Math.max(topShelfStart, midRow - 1);
  const bottomShelfStart = midRow + 1;
  const bottomShelfEnd = Math.min(rCount - 3, bottomShelfStart + 2);

  for (let col = 3; col <= cCount - 4; col += 3) {
    for (let row = topShelfStart; row <= topShelfEnd; row += 1) {
      if (isWithinGrid(grid, row, col)) {
        cells[row][col] = "SHELF";
      }
      if (col + 1 <= cCount - 4 && isWithinGrid(grid, row, col + 1)) {
        cells[row][col + 1] = "SHELF";
      }
    }
    for (let row = bottomShelfStart; row <= bottomShelfEnd; row += 1) {
      if (isWithinGrid(grid, row, col)) {
        cells[row][col] = "SHELF";
      }
      if (col + 1 <= cCount - 4 && isWithinGrid(grid, row, col + 1)) {
        cells[row][col + 1] = "SHELF";
      }
    }
  }

  // Place a few non-blocking obstacles along side staging pillars.
  const candidateObstacles: Array<[number, number]> = [
    [1, Math.min(cCount - 3, 5)],
    [rCount - 2, Math.min(cCount - 4, 8)],
    [midRow, Math.max(2, Math.floor(cCount / 2))],
  ];

  for (const [row, col] of candidateObstacles) {
    if (isWithinGrid(grid, row, col) && cells[row][col] === "EMPTY") {
      cells[row][col] = "OBSTACLE";
    }
  }

  // Multiple pickup points on the left inbound dock.
  const pickupCandidates: Array<[number, number]> = [
    [1, 1],
    [midRow, 0],
    [rCount - 2, 1],
  ];
  const pickupPoints: WarehouseStation[] = [];
  pickupCandidates.forEach(([row, col], idx) => {
    if (isWithinGrid(grid, row, col) && cells[row][col] === "EMPTY") {
      cells[row][col] = "PICKUP";
      pickupPoints.push({
        id: `P-${String(idx + 1).padStart(2, "0")}`,
        type: "PICKUP",
        row,
        col,
      });
    }
  });

  // Multiple drop-off points on the right outbound dispatch bay.
  const dropoffCandidates: Array<[number, number]> = [
    [1, cCount - 2],
    [midRow, cCount - 1],
    [rCount - 2, cCount - 2],
  ];
  const dropoffPoints: WarehouseStation[] = [];
  dropoffCandidates.forEach(([row, col], idx) => {
    if (isWithinGrid(grid, row, col) && cells[row][col] === "EMPTY") {
      cells[row][col] = "DROPOFF";
      dropoffPoints.push({
        id: `D-${String(idx + 1).padStart(2, "0")}`,
        type: "DROPOFF",
        row,
        col,
      });
    }
  });

  // Three robots in valid walkable starting positions.
  const robotTemplates: Array<{
    row: number;
    col: number;
    battery: number;
    status: WarehouseRobot["status"];
    currentTaskId: string | null;
  }> = [
    { row: 1, col: 2, battery: 94, status: "AVAILABLE", currentTaskId: null },
    {
      row: midRow,
      col: 2,
      battery: 78,
      status: "AVAILABLE",
      currentTaskId: null,
    },
    {
      row: rCount - 2,
      col: cCount - 3,
      battery: 88,
      status: "AVAILABLE",
      currentTaskId: null,
    },
  ];

  const robots: WarehouseRobot[] = [];
  robotTemplates.forEach((tpl, idx) => {
    if (isWithinGrid(grid, tpl.row, tpl.col) && cells[tpl.row][tpl.col] === "EMPTY") {
      cells[tpl.row][tpl.col] = "ROBOT";
      robots.push({
        id: `R-${String(idx + 1).padStart(2, "0")}`,
        row: tpl.row,
        col: tpl.col,
        battery: tpl.battery,
        status: tpl.status,
        currentTaskId: tpl.currentTaskId,
      });
    }
  });

  return {
    rows: rCount,
    cols: cCount,
    cells,
    pickupPoints,
    dropoffPoints,
    robots,
  };
}

export function resizeWarehouseGrid(
  grid: WarehouseGridData,
  newRows: number,
  newCols: number,
): WarehouseGridData {
  const safeRows = Math.min(
    MAX_WAREHOUSE_ROWS,
    Math.max(MIN_WAREHOUSE_ROWS, Math.floor(newRows)),
  );
  const safeCols = Math.min(
    MAX_WAREHOUSE_COLS,
    Math.max(MIN_WAREHOUSE_COLS, Math.floor(newCols)),
  );

  const cells: WarehouseCellType[][] = Array.from({ length: safeRows }, (_, r) =>
    Array.from({ length: safeCols }, (__, c) =>
      r < grid.rows && c < grid.cols ? grid.cells[r][c] : "EMPTY",
    ),
  );

  return {
    rows: safeRows,
    cols: safeCols,
    cells,
    pickupPoints: grid.pickupPoints.filter(
      (s) => s.row < safeRows && s.col < safeCols,
    ),
    dropoffPoints: grid.dropoffPoints.filter(
      (s) => s.row < safeRows && s.col < safeCols,
    ),
    robots: grid.robots.filter((r) => r.row < safeRows && r.col < safeCols),
  };
}

export function applyToolToCell(
  grid: WarehouseGridData,
  tool: WarehouseEditorTool,
  row: number,
  col: number,
): {
  grid: WarehouseGridData;
  validation: WarehouseValidationResult;
  notice?: string;
} {
  if (!isWithinGrid(grid, row, col)) {
    return {
      grid,
      validation: {
        ok: false,
        error: `Coordinates (${row}, ${col}) are outside the ${grid.rows} × ${grid.cols} warehouse grid.`,
      },
    };
  }

  if (tool === "SELECT") {
    return { grid, validation: { ok: true } };
  }

  const currentCell = grid.cells[row][col];

  if (tool === "ERASE") {
    if (currentCell === "EMPTY") {
      return {
        grid,
        validation: { ok: true },
        notice: `Cell (${row}, ${col}) is already empty.`,
      };
    }

    const nextCells = cloneCells(grid.cells);
    nextCells[row][col] = "EMPTY";

    return {
      grid: {
        ...grid,
        cells: nextCells,
        pickupPoints: grid.pickupPoints.filter(
          (p) => !(p.row === row && p.col === col),
        ),
        dropoffPoints: grid.dropoffPoints.filter(
          (d) => !(d.row === row && d.col === col),
        ),
        robots: grid.robots.filter((r) => !(r.row === row && r.col === col)),
      },
      validation: { ok: true },
      notice: `Cleared ${currentCell.toLowerCase()} at (${row}, ${col}).`,
    };
  }

  if (tool === "ADD_SHELF") {
    if (currentCell !== "EMPTY") {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cannot place a shelf on occupied cell (${row}, ${col}) containing ${currentCell}.`,
        },
      };
    }

    const nextCells = cloneCells(grid.cells);
    nextCells[row][col] = "SHELF";
    return {
      grid: { ...grid, cells: nextCells },
      validation: { ok: true },
      notice: `Shelf placed at (${row}, ${col}).`,
    };
  }

  if (tool === "ADD_OBSTACLE") {
    if (currentCell === "ROBOT") {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cannot place an obstacle on a robot at (${row}, ${col}).`,
        },
      };
    }
    if (currentCell !== "EMPTY") {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cannot place an obstacle on occupied cell (${row}, ${col}) containing ${currentCell}.`,
        },
      };
    }

    const nextCells = cloneCells(grid.cells);
    nextCells[row][col] = "OBSTACLE";
    return {
      grid: { ...grid, cells: nextCells },
      validation: { ok: true },
      notice: `Obstacle placed at (${row}, ${col}).`,
    };
  }

  if (tool === "ADD_PICKUP") {
    if (!isWalkableCell(currentCell)) {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cannot place a pickup point on blocked cell (${row}, ${col}) (${currentCell}).`,
        },
      };
    }
    if (currentCell !== "EMPTY") {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cell (${row}, ${col}) is already occupied by ${currentCell}. Erase it first.`,
        },
      };
    }

    const id = formatSequentialId(
      "P",
      grid.pickupPoints.map((p) => p.id),
    );
    const nextCells = cloneCells(grid.cells);
    nextCells[row][col] = "PICKUP";

    return {
      grid: {
        ...grid,
        cells: nextCells,
        pickupPoints: [
          ...grid.pickupPoints,
          { id, type: "PICKUP", row, col },
        ],
      },
      validation: { ok: true },
      notice: `Pickup point ${id} placed at (${row}, ${col}).`,
    };
  }

  if (tool === "ADD_DROPOFF") {
    if (!isWalkableCell(currentCell)) {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cannot place a drop-off point on blocked cell (${row}, ${col}) (${currentCell}).`,
        },
      };
    }
    if (currentCell !== "EMPTY") {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cell (${row}, ${col}) is already occupied by ${currentCell}. Erase it first.`,
        },
      };
    }

    const id = formatSequentialId(
      "D",
      grid.dropoffPoints.map((d) => d.id),
    );
    const nextCells = cloneCells(grid.cells);
    nextCells[row][col] = "DROPOFF";

    return {
      grid: {
        ...grid,
        cells: nextCells,
        dropoffPoints: [
          ...grid.dropoffPoints,
          { id, type: "DROPOFF", row, col },
        ],
      },
      validation: { ok: true },
      notice: `Drop-off point ${id} placed at (${row}, ${col}).`,
    };
  }

  if (tool === "ADD_ROBOT") {
    if (currentCell === "ROBOT") {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cannot place two robots on the same cell (${row}, ${col}).`,
        },
      };
    }
    if (!isWalkableCell(currentCell)) {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cannot place a robot on blocked cell (${row}, ${col}) (${currentCell}).`,
        },
      };
    }
    if (currentCell !== "EMPTY") {
      return {
        grid,
        validation: {
          ok: false,
          error: `Cell (${row}, ${col}) is occupied by ${currentCell}. Place robots on empty walkable cells.`,
        },
      };
    }

    const id = formatSequentialId(
      "R",
      grid.robots.map((r) => r.id),
    );
    const nextCells = cloneCells(grid.cells);
    nextCells[row][col] = "ROBOT";

    return {
      grid: {
        ...grid,
        cells: nextCells,
        robots: [
          ...grid.robots,
          {
            id,
            row,
            col,
            battery: 100,
            status: "AVAILABLE",
            currentTaskId: null,
          },
        ],
      },
      validation: { ok: true },
      notice: `Robot ${id} placed at (${row}, ${col}).`,
    };
  }

  return { grid, validation: { ok: true } };
}

export function getSelectedCellDetails(
  grid: WarehouseGridData,
  row: number,
  col: number,
): SelectedCellDetails | null {
  if (!isWithinGrid(grid, row, col)) {
    return null;
  }

  const cellType = grid.cells[row][col];
  const station =
    grid.pickupPoints.find((p) => p.row === row && p.col === col) ??
    grid.dropoffPoints.find((d) => d.row === row && d.col === col) ??
    null;
  const robot = grid.robots.find((r) => r.row === row && r.col === col) ?? null;

  return {
    row,
    col,
    cellType,
    walkable: isWalkableCell(cellType),
    station,
    robot,
  };
}

export function computeWarehouseStats(grid: WarehouseGridData): WarehouseStats {
  let shelfCount = 0;
  let obstacleCount = 0;

  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const cell = grid.cells[row][col];
      if (cell === "SHELF") shelfCount += 1;
      else if (cell === "OBSTACLE") obstacleCount += 1;
    }
  }

  const totalCells = grid.rows * grid.cols;
  const blockedCells = shelfCount + obstacleCount;
  const walkableCells = totalCells - blockedCells;

  return {
    rows: grid.rows,
    cols: grid.cols,
    totalCells,
    walkableCells,
    blockedCells,
    shelfCount,
    obstacleCount,
    robotCount: grid.robots.length,
    pickupCount: grid.pickupPoints.length,
    dropoffCount: grid.dropoffPoints.length,
  };
}
