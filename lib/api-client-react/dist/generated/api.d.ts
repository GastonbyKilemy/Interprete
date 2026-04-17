import type { QueryKey, UseQueryOptions, UseQueryResult } from "@tanstack/react-query";
import type { ErrorResponse, FullAnalysis, HealthStatus, PlanStats, SavedAnalysis } from "./api.schemas";
import { customFetch } from "../custom-fetch";
import type { ErrorType } from "../custom-fetch";
type AwaitedInput<T> = PromiseLike<T> | T;
type Awaited<O> = O extends AwaitedInput<infer T> ? T : never;
type SecondParameter<T extends (...args: never) => unknown> = Parameters<T>[1];
/**
 * Returns server health status
 * @summary Health check
 */
export declare const getHealthCheckUrl: () => string;
export declare const healthCheck: (options?: RequestInit) => Promise<HealthStatus>;
export declare const getHealthCheckQueryKey: () => readonly ["/api/healthz"];
export declare const getHealthCheckQueryOptions: <TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData> & {
    queryKey: QueryKey;
};
export type HealthCheckQueryResult = NonNullable<Awaited<ReturnType<typeof healthCheck>>>;
export type HealthCheckQueryError = ErrorType<unknown>;
/**
 * @summary Health check
 */
export declare function useHealthCheck<TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * Returns recently analyzed plans
 * @summary List recent plan analyses
 */
export declare const getListAnalysesUrl: () => string;
export declare const listAnalyses: (options?: RequestInit) => Promise<SavedAnalysis[]>;
export declare const getListAnalysesQueryKey: () => readonly ["/api/plans/analyses"];
export declare const getListAnalysesQueryOptions: <TData = Awaited<ReturnType<typeof listAnalyses>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAnalyses>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAnalyses>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAnalysesQueryResult = NonNullable<Awaited<ReturnType<typeof listAnalyses>>>;
export type ListAnalysesQueryError = ErrorType<unknown>;
/**
 * @summary List recent plan analyses
 */
export declare function useListAnalyses<TData = Awaited<ReturnType<typeof listAnalyses>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAnalyses>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Get a specific plan analysis
 */
export declare const getGetAnalysisUrl: (id: string) => string;
export declare const getAnalysis: (id: string, options?: RequestInit) => Promise<FullAnalysis>;
export declare const getGetAnalysisQueryKey: (id: string) => readonly [`/api/plans/analyses/${string}`];
export declare const getGetAnalysisQueryOptions: <TData = Awaited<ReturnType<typeof getAnalysis>>, TError = ErrorType<ErrorResponse>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAnalysis>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAnalysis>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAnalysisQueryResult = NonNullable<Awaited<ReturnType<typeof getAnalysis>>>;
export type GetAnalysisQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a specific plan analysis
 */
export declare function useGetAnalysis<TData = Awaited<ReturnType<typeof getAnalysis>>, TError = ErrorType<ErrorResponse>>(id: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAnalysis>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * Returns summary stats across all analyzed plans
 * @summary Get analysis statistics
 */
export declare const getGetPlanStatsUrl: () => string;
export declare const getPlanStats: (options?: RequestInit) => Promise<PlanStats>;
export declare const getGetPlanStatsQueryKey: () => readonly ["/api/plans/stats"];
export declare const getGetPlanStatsQueryOptions: <TData = Awaited<ReturnType<typeof getPlanStats>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPlanStats>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPlanStats>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPlanStatsQueryResult = NonNullable<Awaited<ReturnType<typeof getPlanStats>>>;
export type GetPlanStatsQueryError = ErrorType<unknown>;
/**
 * @summary Get analysis statistics
 */
export declare function useGetPlanStats<TData = Awaited<ReturnType<typeof getPlanStats>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPlanStats>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export {};
//# sourceMappingURL=api.d.ts.map