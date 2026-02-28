import { Request, Response, NextFunction } from "express";
import { asyncHandler } from "../utils/async-handler";
import { ApiResponse } from "../utils/api-response";
import { HTTP_STATUS } from "../utils/http-status";

const healthcheck = asyncHandler(
    async (req: Request, res: Response, next: NextFunction) => {
        const response = new ApiResponse(
            HTTP_STATUS.OK,
            null,
            "Service is up and running"
        );
        res.status(HTTP_STATUS.OK).json(response);
    }
);

export { healthcheck };