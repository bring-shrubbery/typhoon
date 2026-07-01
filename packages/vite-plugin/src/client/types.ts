// Re-export generated schema types
export type {
  DiscoverySchema,
  TypeDescriptor,
  TypeRef,
  FieldDescriptor,
  ServiceDescriptor,
  EndpointDescriptor,
  GoIdentifier,
} from "../devserver/types_typhoon_dev_cmd_typhoon_internal_dev";

/** RPC error reported by @typhoon/client */
export interface TyphoonRpcError {
  service: string;
  method: string;
  code: string;
  message: string;
  timestamp: number;
}
