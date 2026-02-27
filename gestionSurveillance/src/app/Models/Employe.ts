
import { Type_conge } from './Type_conge';
import { Compte } from './User';

export class Employe {
 id: number;
  nomComplet: string;
  matricule: string;
  poste: string;
  departement: string;
  localisation: string;
  phone: string;
  compte: Compte | null;
  statut: string ;
  Type_conge: Type_conge;


    constructor(id: number,
        nomComplet: string,
        matricule: string,
        poste: string,
        departement: string,
        localisation: string,
        phone: string,
        compte: Compte | null , statut: string, type_conge: Type_conge) {
        this.id = id;
        this.nomComplet = nomComplet;
        this.matricule = matricule;
        this.poste = poste;
        this.departement = departement;
        this.localisation = localisation;
        this.phone = phone;
        this.compte = compte;
        this.statut = statut;
        this.Type_conge = type_conge;
    }

    equals(other: Employe): boolean {
        if (!(other instanceof Employe)) {
            return false;
        }
        return this.id === other.id;
    }


}