import { describeRepositoryContracts } from '../contracts/repository-contracts';
import { createInMemoryRepositories } from './in-memory-repositories';

describeRepositoryContracts('In-memory', createInMemoryRepositories);
